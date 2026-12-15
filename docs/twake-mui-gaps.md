# twake-mui gaps

What the frontend builds in `apps/frontend/src/ds/` because twake-mui 23.2
does not offer it, and what twake-mui itself gets wrong. Everything here is
meant to move to twake-ui or disappear: a twake-mui component close enough to
what a screen needs is used as it is, even when a mockup draws it otherwise.

`ds/` is the one layer of the frontend that may use `@mui/*`, `@emotion/*`,
`styled` and `sx`, and it knows nothing of the other layers, the router,
i18n or queries: a component takes its labels and links as props, as a
twake-ui component would. The lint enforces both (see
[architecture](architecture.md#layers)).

| Component                                                | Used for                                                                                                                                                                                   | Meanwhile                                                                                    | Where                              | What twake-ui would need                                                                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `AppFrame`, `FabSlot`, `ViewRoot`, `ListPane`            | The Twake bar in the page flow above the `Layout`; the floating action button above the mobile bottom navigation; a focus target for the view; a list view that scrolls inside the content | Styled wrappers                                                                              | Every screen                       | A `Layout` under a bar in the page flow, as `@linagora/twake-bar`; a slot for the mobile Fab                                    |
| `RowMenu`                                                | The "more actions" button of a row                                                                                                                                                         | IconButton, Dots, `ActionsMenuWrapper`                                                       | Room rows, recordings, admin rooms | A name for the button of `ActionsMenuButton`, the same "Menu" on every row, and actions given as plain items                    |
| `DataTable`, `DataTableRow`, `DataTableCell`, `MenuCell` | A list in columns whose headers sort it, as in Twake Drive, with actions always shown or shown on hover, as in Twake Mail; its headers may be left to screen readers                       | MUI `Table` and `TableSortLabel`, a styled row hiding the actions until hover or focus       | Rooms, recordings, admin rooms     | A plain table: `VirtualizedTable` scrolls on its own and renders only the visible rows, and no component shows actions on hover |
| `SettingsOption`                                         | Settings in groups, as the Preferences of Twake Mail: a heading per group, one row per option with its title, description and control                                                      | twake-mui `List`, `ListItem`, `ListItemText` and `Switch`, the switch named by its text      | Room page                          | One settings row component shared by Mail and the other apps                                                                    |
| `FilterSelect`                                           | A filter of a list, as the Type and Contact filters of Twake Drive: a button opening a list of options to search, and a button removing the filter                                         | A styled `Button`, a `Popover` holding an open `Autocomplete`                                | Recordings, by room                | A filter component: Drive builds the same on cozy-ui                                                                            |
| `FramedDialog`                                           | The picker of Twake Drive in a dialog: named, a progress indicator until the framed page is ready, an error with a retry, full screen on phones                                            | twake-mui `Dialog` around the box cozy-interapp puts the frame in, reduced from Twake Mail's | Presentation of a room             | A dialog variant for framed apps: Mail, Calendar and Chat embed the Drive picker too                                            |
| `PlayIcon`                                               | A play triangle on the menu items that start a meeting                                                                                                                                     | An SVG drawn on the 16 × 16 grid of twake-icons, given to its `Icon`                         | Menu of a room                     | A `Play` icon in twake-icons: it only has the triangle inside its `Videos` screen                                               |
| `PdfPage`                                                | A page of a PDF drawn with pdf.js, fitted to its box                                                                                                                                       | A canvas drawn by pdf.js, loaded on first use                                                | Presentation thumbnail and viewer  | A file viewer able to draw PDFs, shared with Twake Drive                                                                        |
| `DocumentThumbnail`                                      | The first page of a document as a 16:9 card that opens it                                                                                                                                  | A `ButtonBase` with a `PdfPage` or an image                                                  | Presentation of a room             | A file card with thumbnail, as in Twake Drive                                                                                   |
| `SlideViewer`                                            | A document full screen, one page at a time, with arrows and a counter                                                                                                                      | A `Modal` with a dark stage and a `PdfPage`                                                  | Presentation of a room             | Twake Drive's viewer, as a component                                                                                            |
| `SortMenu`                                               | The sort of a list without headers                                                                                                                                                         | `DropdownButton`, a `Menu` of radio items                                                    | Rooms                              | A sort button, as in Twake Drive on phones                                                                                      |
| `LinkField`                                              | A link to share, with the button that copies it                                                                                                                                            | A grey pill, a ghost `Button`                                                                | Room page, room just created       | A copy field, for every app that shares a link                                                                                  |
| `PageSection`                                            | A section of a page: heading, description, action, frame                                                                                                                                   | `Box` and `Typography`                                                                       | Room page                          | A section heading                                                                                                               |
| `SessionIcon`, `RoomPicture`                             | The round icon of a session; the picture of a room just created                                                                                                                            | SVGs of the mockups                                                                          | Rooms, banners; creation of a room | The icon in twake-icons                                                                                                         |

## Problems in twake-mui

- `NavLink` is a `div` with `role="button"`: a navigation entry should be a
  link. The app passes `role="link"` and `aria-current`, and navigates on
  click; there is no `href`, so a middle click does not open a new tab.
- `Main` renders `<main>` and `Content` adds `role="main"`: two main
  landmarks. The app passes `role={undefined}` to `Content`.
- `Chip` draws its delete icon as an `IconButton` without a name, inside a
  chip that is itself a button once clickable (axe `button-name`,
  `nested-interactive`). The app does not delete chips.
- `ProgressionBanner` is an `Alert`, `role="alert"` by default: a screen
  reader is interrupted whenever its text changes. The app passes
  `role="group"`.
- The coloured texts of some variants are under 4.5:1 on white: the outlined
  success `Chip` (2.24:1), the primary ghost `Button` and `Chip` (3.31:1).
  The app uses the default colour for the former and `color="inherit"` for
  the ghost buttons.
- The palette is under the 4.5:1 contrast of WCAG 2.1 AA for normal text:
  the primary blue `#0a84ff` is 3.64:1 on white (white text on it too, and
  2.96:1 on the selected navigation background `#e5e8eb` or `#e6e8eb`,
  3.19:1 on the selected list row `#f0f0f0`), the
  secondary text `#868687` is 3.63:1 on white, the `ListSubheader` draws
  `#838384` on `#f6f6f6`, the secondary text of a selected list item
  `#818182` on `#f0f0f0`, the subtitle of the empty `MemberList`
  `#848486` on `#fafafa` (3.58:1), the success `Chip` and `Alert` white on `#00c853`
  (about 2:1),
  and the primary Fab `#006bd8` on `#d2e9ff`, all under 4.5:1. Every primary button, selected
  navigation entry, field label and secondary list text is concerned. The
  app keeps the Twake theme; the e2e accessibility check lists these pairs as
  known and reports them on each run (`upstream a11y` annotation). twake-mui
  has a high contrast scheme since; the app only follows the light and dark
  ones.

## Problems in twake-bar

- The e2e check runs axe on the bar apart and reports what it finds there
  without failing: a control whose name does not hold its visible text
  (`label-content-name-mismatch`, serious) and, on the public pages, a
  `color-contrast` under 4.5:1.
