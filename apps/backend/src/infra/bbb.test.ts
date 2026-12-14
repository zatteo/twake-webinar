import { describe, expect, it } from 'vitest'
import { BbbError, httpBbb } from './bbb.ts'

interface Sent {
  method: string
  call: string
  params: Record<string, string>
  body: string | null
}

type Answer = string | { status: number; headers?: Record<string, string> }

const success = (fields = '') =>
  `<response><returncode>SUCCESS</returncode>${fields}</response>`
const failure = (key: string, message: string) =>
  `<response><returncode>FAILED</returncode><messageKey>${key}</messageKey><message>${message}</message></response>`

// A BBB that answers what the case gives it and keeps what it was asked.
function bbbAnswering(...answers: Answer[]) {
  const sent: Sent[] = []
  const urls: string[] = []
  const bbb = httpBbb({
    url: 'https://bbb.test/bigbluebutton/',
    secret: 's3cret',
    fetch: (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const params = Object.fromEntries(url.searchParams)
      delete params.checksum
      urls.push(url.href)
      sent.push({
        method: init?.method ?? 'GET',
        call: url.pathname.split('/').at(-1) ?? '',
        params,
        body: typeof init?.body === 'string' ? init.body : null
      })
      const answer = answers.shift() ?? success()
      return Promise.resolve(
        typeof answer === 'string'
          ? new Response(answer, { headers: { 'content-type': 'text/xml' } })
          : new Response(null, answer)
      )
    }
  })
  return { bbb, sent, urls }
}

describe('the calls to BBB', () => {
  it('signs a link with the checksum BBB computes', async () => {
    const { bbb, urls } = bbbAnswering()
    // sha256 of the call, its query and the secret, as `sha256sum` gives it
    expect(
      bbb.joinUrl({
        fullName: 'Ada Lovelace',
        meetingID: 'abc-123',
        role: 'MODERATOR'
      })
    ).toBe(
      'https://bbb.test/bigbluebutton/api/join?fullName=Ada+Lovelace&meetingID=abc-123&role=MODERATOR&checksum=4cfc9e6aa762476344078051ff7ce99e6e9f250760e2d6c2f4aef3ceff59aeab'
    )
    await bbb.getRecordings({})
    expect(urls).toEqual([
      'https://bbb.test/bigbluebutton/api/getRecordings?checksum=57e81dc6992e3717c7d69a029d7dc5f5ce0cb70dcdc737fd26dc815c92dcc50d'
    ])
  })

  it('creates a meeting, with the presentation as a document BBB fetches', async () => {
    const { bbb, sent } = bbbAnswering(
      success(
        '<meetingID>abc-123</meetingID><createTime>1765270000000</createTime>'
      ),
      success('<createTime>1765270000001</createTime>')
    )
    expect(await bbb.create({ meetingID: 'abc-123', name: 'Daily' })).toEqual({
      createTime: '1765270000000'
    })
    expect(
      await bbb.create(
        { meetingID: 'abc-123' },
        {
          url: 'https://app.test/api/presentations/1?expires=2&token=3',
          filename: 'Q&A "final" <v2>.pdf'
        }
      )
    ).toEqual({ createTime: '1765270000001' })
    expect(sent).toEqual([
      {
        method: 'GET',
        call: 'create',
        params: { meetingID: 'abc-123', name: 'Daily' },
        body: null
      },
      {
        method: 'POST',
        call: 'create',
        params: { meetingID: 'abc-123' },
        body: `<?xml version='1.0' encoding='UTF-8'?><modules><module name="presentation"><document url="https://app.test/api/presentations/1?expires=2&amp;token=3" filename="Q&amp;A &quot;final&quot; &lt;v2&gt;.pdf"/></module></modules>`
      }
    ])
  })

  it('tells a meeting that runs from one BBB does not know', async () => {
    const { bbb, sent } = bbbAnswering(
      success(
        '<meetingID>abc-123</meetingID><createTime>1765270000000</createTime><running>true</running><participantCount>2</participantCount>'
      ),
      failure('notFound', 'We could not find a meeting with that meeting ID')
    )
    expect(await bbb.getMeetingInfo('abc-123')).toEqual({
      running: true,
      participantCount: 2,
      createTime: '1765270000000'
    })
    expect(await bbb.getMeetingInfo('gone')).toBeNull()
    expect(sent.map(request => [request.call, request.params])).toEqual([
      ['getMeetingInfo', { meetingID: 'abc-123' }],
      ['getMeetingInfo', { meetingID: 'gone' }]
    ])
  })

  it('fails when BBB does not answer, never taking a meeting for ended', async () => {
    const { bbb } = bbbAnswering(
      { status: 502 },
      failure('checksumError', 'Checksums do not match'),
      'not xml at all'
    )
    await expect(bbb.getMeetingInfo('abc-123')).rejects.toThrow(
      new BbbError('getMeetingInfo', 'http', '502')
    )
    await expect(bbb.getMeetingInfo('abc-123')).rejects.toMatchObject({
      messageKey: 'checksumError'
    })
    await expect(bbb.getMeetingInfo('abc-123')).rejects.toThrow(BbbError)
  })

  it('reads the recordings of BBB, one or many', async () => {
    const recording = (id: string, more: string) =>
      `<recording><recordID>${id}</recordID><meetingID>abc-123</meetingID><name>Daily</name><published>true</published><protected>false</protected><startTime>1765274400000</startTime><endTime>1765278000000</endTime><participants>3</participants>${more}</recording>`
    const { bbb, sent } = bbbAnswering(
      success(
        `<recordings>${recording(
          'rec-1',
          '<metadata><name>Kickoff</name><gl-listed>true</gl-listed></metadata><playback><format><type>presentation</type><url>https://bbb.test/playback/presentation/2.3/rec-1</url><length>58</length></format></playback>'
        )}</recordings>`
      ),
      success(
        `<recordings>${recording(
          'rec-1',
          '<metadata></metadata><playback><format><type>presentation</type><url>https://bbb.test/p/rec-1</url><length>58</length></format><format><type>video</type><url>https://bbb.test/v/rec-1/</url><length>60</length></format></playback>'
        )}${recording('rec-2', '')}</recordings>`
      ),
      success(
        '<recordings></recordings><messageKey>noRecordings</messageKey><message>There are no recordings for the meeting(s).</message>'
      )
    )

    expect(await bbb.getRecordings({ recordId: 'rec-1' })).toEqual([
      {
        recordId: 'rec-1',
        meetingId: 'abc-123',
        name: 'Kickoff',
        published: true,
        protected: false,
        metadata: { name: 'Kickoff', 'gl-listed': 'true' },
        startTime: new Date('2025-12-09T10:00:00Z'),
        endTime: new Date('2025-12-09T11:00:00Z'),
        participants: 3,
        formats: [
          {
            type: 'presentation',
            url: 'https://bbb.test/playback/presentation/2.3/rec-1',
            lengthMinutes: 58
          }
        ]
      }
    ])
    const many = await bbb.getRecordings({ meetingId: 'abc-123' })
    expect(
      many.map(r => [r.recordId, r.name, r.formats.map(f => f.type)])
    ).toEqual([
      ['rec-1', 'Daily', ['presentation', 'video']],
      ['rec-2', 'Daily', []]
    ])
    expect(await bbb.getRecordings({ meetingId: 'empty' })).toEqual([])
    expect(sent.map(request => request.params)).toEqual([
      { recordID: 'rec-1' },
      { meetingID: 'abc-123' },
      { meetingID: 'empty' }
    ])
  })

  it('publishes, changes and deletes a recording by its id', async () => {
    const { bbb, sent } = bbbAnswering()
    await bbb.publishRecordings('rec-1', false)
    await bbb.updateRecordings('rec-1', {
      meta_name: 'Kickoff',
      protect: 'true'
    })
    await bbb.deleteRecordings('rec-1')
    expect(sent.map(request => [request.call, request.params])).toEqual([
      ['publishRecordings', { recordID: 'rec-1', publish: 'false' }],
      [
        'updateRecordings',
        { recordID: 'rec-1', meta_name: 'Kickoff', protect: 'true' }
      ],
      ['deleteRecordings', { recordID: 'rec-1' }]
    ])
  })

  it('gives the size of a file BBB serves, none when it does not', async () => {
    const { bbb, sent } = bbbAnswering(
      { status: 200, headers: { 'content-length': '1048576' } },
      { status: 404, headers: { 'content-length': '153' } },
      { status: 200 }
    )
    const file = 'https://bbb.test/playback/video/rec-1/video-0.m4v'
    expect(await bbb.fileSize(file)).toBe(1_048_576)
    expect(await bbb.fileSize(file)).toBeNull()
    expect(await bbb.fileSize(file)).toBeNull()
    expect(sent.map(request => request.method)).toEqual([
      'HEAD',
      'HEAD',
      'HEAD'
    ])
  })
})
