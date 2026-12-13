# Technical blueprint

## Where we are going

People need to find and revisit saved websites. Build a bookmarks web app with a searchable library and a detail page. Users can find a bookmark, preview its website and return to the library without opening another screen.

## Worked example

You open the library and search for “pasta”. The bookmark list shows “Easy Pasta Recipe”. You click its title and see a preview with ingredients including pasta, tomatoes and olive oil. You click Back to return to the library.

## Design and build order

Build the library and bookmark detail as two views in the browser. The library requests folders and bookmark records from a bookmark source. It passes the available records and search text to a search component, which returns matching records or an empty list. Clicking a title passes the selected record to the detail view. A preview component requests the website preview and reports success or failure.

Keep bookmark loading separate from search results so a failed request cannot appear as an empty search. Keep the Back button independent of preview loading so users can always return. Some websites may prevent previews, so the detail view needs a fallback message.

Build the two views and navigation first, then connect the bookmark source, implement search and add the preview component. Test loading, empty results and failures before checking both layouts on narrow screens. Searching loaded records in the browser is a proposed starting point. It keeps search simple but may become slow for large libraries.

Adding, editing and deleting bookmarks, managing folders, signing in and sharing are outside this design.

## Architecture and data flow

```mermaid
flowchart TD
  C1["Browser"]
  C2["Library"]
  C3["Bookmark source"]
  C4["Search"]
  C5["Bookmark detail"]
  C6["Preview"]
  C1 -->|"1. Open app and request saved bookmarks"| C2
  C2 -->|"2. Request folders and saved bookmarks"| C3
  C3 -->|"3. Return folders and bookmark records"| C2
  C3 -->|"4. Report bookmark loading failure"| C2
  C2 -->|"5. Send search text and available bookmarks"| C4
  C4 -->|"6. Return matches or an empty list"| C2
  C2 -->|"7. Pass selected bookmark when title is clicked"| C5
  C5 -->|"8. Request preview for selected website"| C6
  C6 -->|"9. Return website preview"| C5
  C6 -->|"10. Report unavailable preview"| C5
  C5 -->|"11. Return when Back is clicked"| C2
```

| Step | From | What happens | To | Requirements |
| --- | --- | --- | --- | --- |
| <a id="flow-1"></a>1 | Browser | Open app and request saved bookmarks | Library | [R-001](#r-001), [R-002](#r-002) |
| <a id="flow-2"></a>2 | Library | Request folders and saved bookmarks | Bookmark source | [R-002](#r-002), [R-003](#r-003) |
| <a id="flow-3"></a>3 | Bookmark source | Return folders and bookmark records | Library | [R-002](#r-002), [R-003](#r-003) |
| <a id="flow-4"></a>4 | Bookmark source | Report bookmark loading failure | Library | [R-002](#r-002), [R-003](#r-003) |
| <a id="flow-5"></a>5 | Library | Send search text and available bookmarks | Search | [R-003](#r-003) |
| <a id="flow-6"></a>6 | Search | Return matches or an empty list | Library | [R-003](#r-003) |
| <a id="flow-7"></a>7 | Library | Pass selected bookmark when title is clicked | Bookmark detail | [R-001](#r-001), [R-004](#r-004) |
| <a id="flow-8"></a>8 | Bookmark detail | Request preview for selected website | Preview | [R-004](#r-004) |
| <a id="flow-9"></a>9 | Preview | Return website preview | Bookmark detail | [R-004](#r-004) |
| <a id="flow-10"></a>10 | Preview | Report unavailable preview | Bookmark detail | [R-004](#r-004) |
| <a id="flow-11"></a>11 | Bookmark detail | Return when Back is clicked | Library | [R-001](#r-001), [R-004](#r-004) |

## Screen layouts

Read rows from top to bottom and regions from left to right. Sample content illustrates the layout. Brackets indicate controls. Widths are approximate. The placement rules below each sketch take precedence.

<a id="screen-1"></a>

### Screen 1 · Library

Open the app or click Back on a bookmark detail page. Find a saved website and click its title to leave the library.

```text
+----------------------------------------------------------------------------+
| 1. Search bookmarks                                                        |
| [Search bookmarks...]                                                      |
+------------------+---------------------------------------------------------+
| 2. Folders       | 3. Bookmarks                                            |
| [All bookmarks]  | [Easy Pasta Recipe]                                     |
| [Recipes]        | [Weekend in Paris]                                      |
| [Travel]         |                                                         |
+------------------+---------------------------------------------------------+
```

| Region | Row · column | Width | Placement and content | Interaction | Requirements |
| --- | --- | --- | --- | --- | --- |
| <a id="screen-1-region-1"></a>1. Search bookmarks | 1 · 1 | 4/4 | A single full-width search field sits above the folders and bookmark list, aligned with their outer edges. | Entering a query updates the bookmark list. Clearing the field restores the available bookmarks. Searching titles as the user types is proposed. | [R-002](#r-002), [R-003](#r-003) |
| <a id="screen-1-region-2"></a>2. Folders | 2 · 1 | 1/4 | A narrow left sidebar takes roughly one quarter of the available width. Folder names appear in a left-aligned vertical list below the heading. | Proposed behavior is to highlight the selected folder and show its bookmarks. All bookmarks removes the folder filter. | [R-002](#r-002) |
| <a id="screen-1-region-3"></a>3. Bookmarks | 2 · 2 | 3/4 | The wider right column takes roughly three quarters of the available width. Each bookmark title appears as a separate left-aligned link below the heading. | Clicking a title opens its detail page. When a search has no matches, replace the links with “No bookmarks found.” and keep the search field and folders visible. | [R-001](#r-001), [R-002](#r-002), [R-003](#r-003), [R-004](#r-004) |

**Screen states** — Initially show available folders and bookmarks. A matching query shows filtered results. An unmatched query shows “No bookmarks found.” Proposed additional states are “Loading bookmarks…” while waiting, “No saved bookmarks yet.” for an empty library and “Couldn’t load bookmarks.” with [Retry] if loading fails.

**Small screens** — Proposed layout on narrow screens keeps search first, followed by folders and then the bookmark list. Each section uses the full width.

<a id="screen-2"></a>

### Screen 2 · Bookmark detail

Click a bookmark title in the library to preview the saved website. Click Back to return to the library.

```text
+------------------+---------------------------------------------------------+
| 1. Back          | 2. Bookmark title                                       |
| [Back]           | Easy Pasta Recipe                                       |
+------------------+---------------------------------------------------------+
| 3. Page preview                                                            |
| Easy Pasta Recipe                                                          |
| Ingredients                                                                |
| Pasta, tomatoes, olive oil                                                 |
+----------------------------------------------------------------------------+
```

| Region | Row · column | Width | Placement and content | Interaction | Requirements |
| --- | --- | --- | --- | --- | --- |
| <a id="screen-2-region-1"></a>1. Back | 1 · 1 | 1/4 | Place a compact Back button at the upper left, above the preview. | Return to the library. Preserving the previous search and folder selection is proposed. | [R-001](#r-001), [R-004](#r-004) |
| <a id="screen-2-region-2"></a>2. Bookmark title | 1 · 2 | 3/4 | Show the selected bookmark title to the right of Back, left-aligned and vertically centered with the button. | The title identifies the bookmark being previewed. | [R-004](#r-004) |
| <a id="screen-2-region-3"></a>3. Page preview | 2 · 1 | 4/4 | Use the full content width below the header for the selected website’s preview. The sample text illustrates possible preview content. | Display the selected website’s preview. Keep Back available while the preview loads and if it cannot be displayed. | [R-004](#r-004) |

**Screen states** — A successful load shows the selected website’s preview. Proposed waiting and failure messages are “Loading preview…” and “Preview unavailable.” Back remains available in both states.

**Small screens** — Proposed layout on narrow screens places Back above the title and fits the preview to the available width.

## R-001

**Required behavior** — Provide a simple bookmarks web app with exactly two screens, the library and the bookmark detail page.

Use a browser view controller with two views, Library and Bookmark detail. Start in Library. When a user clicks a bookmark title, store the selected record and display Bookmark detail. Back switches the view to Library. Render loading, empty and failure messages inside the current view so they require no additional screens.

**See also** — [Flow 1](#flow-1) · [Flow 7](#flow-7) · [Flow 11](#flow-11) · [Screen 1 · region 3](#screen-1-region-3) · [Screen 2 · region 1](#screen-2-region-1)

**Test** — Open the app, click a bookmark title and click Back.

**Expected result** — The library opens first, the detail page replaces it and Back restores the library. Only two screens appear.

Sources · Message 1 · [N1](#note-1)

## R-002

**Required behavior** — Place the search field above both library columns. Show folders in a narrow left sidebar and bookmarks in a wider list on the right.

Build the library as a two-column grid with a full-width search field in the first row, aligned with the outer edges of both columns. Give the left sidebar roughly one quarter of the width and the right column three quarters. Under Folders, display a left-aligned vertical list of folder names. Under Bookmarks, render each title as a separate left-aligned link. Request folders and bookmarks together when the library opens. Proposed behavior is to highlight the selected folder, filter the available records by folder and let All bookmarks remove that filter. On narrow screens, the proposed layout stacks search, folders and bookmarks in that order at full width.

**See also** — [Flow 1](#flow-1) · [Flow 2](#flow-2) · [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Screen 1 · region 1](#screen-1-region-1) · [Screen 1 · region 2](#screen-1-region-2) · [Screen 1 · region 3](#screen-1-region-3)

**Test** — Open the library on a desktop with Recipes and Travel folders and several bookmarks. Select Recipes, select All bookmarks and then narrow the browser window.

**Expected result** — Search spans both columns above a narrow left sidebar and a wider right list. With the proposed filtering enabled, Recipes is highlighted and shows its bookmarks, and All bookmarks restores the full list. The proposed narrow layout shows search first, folders second and bookmarks last.

Sources · Message 1 · [N2](#note-2)

## R-003

**Required behavior** — Show matching bookmarks when the user searches. Display an empty result when nothing matches.

Keep the search text and loaded bookmark records separate. Pass the query and available records to the search component. The proposed matching rule checks whether each title contains the query, ignoring letter case, on every change to the field. An empty query returns all available records within the current folder filter. Replace the bookmark links with “No bookmarks found.” when a search has no matches, keeping search and folders visible. Proposed source states show “Loading bookmarks…” while waiting, “No saved bookmarks yet.” when the source returns no records, and “Couldn’t load bookmarks.” with Retry on failure. Retry repeats the source request and applies the current query after a successful response.

**See also** — [Flow 2](#flow-2) · [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Flow 5](#flow-5) · [Flow 6](#flow-6) · [Screen 1 · region 1](#screen-1-region-1) · [Screen 1 · region 3](#screen-1-region-3)

**Test** — Search for “pasta” in a library containing “Easy Pasta Recipe”, replace it with an unmatched term and clear the field. Then simulate a delayed response, an empty library and a failed request followed by a successful Retry.

**Expected result** — The recipe appears for “pasta”. An unmatched term shows “No bookmarks found.” in the list area while search and folders remain visible. Clearing the field restores the available records. The proposed source states distinguish waiting, an empty library and a failed request. Retry restores the results when the source responds successfully.

Sources · Message 1 · [N3](#note-3)

## R-004

**Required behavior** — Make each bookmark title open its detail page. Show a preview of the selected website and a Back button that returns to the library.

Bind each title link to its bookmark record. In the detail header, place a compact Back button at the upper left and the selected title to its right, left-aligned and vertically centered with the button. Use roughly one quarter of the header width for the button region and three quarters for the title. Render the preview across the full width below the header. Request the preview using the selected website address and display the result only if that bookmark is still selected. Proposed messages are “Loading preview…” while waiting and “Preview unavailable.” on failure. Keep Back usable in every state. The proposed return behavior restores the previous query and folder selection. On narrow screens, the proposed layout places Back above the title and fits the preview to the available width.

**See also** — [Flow 7](#flow-7) · [Flow 8](#flow-8) · [Flow 9](#flow-9) · [Flow 10](#flow-10) · [Flow 11](#flow-11) · [Screen 1 · region 3](#screen-1-region-3) · [Screen 2 · region 1](#screen-2-region-1) · [Screen 2 · region 2](#screen-2-region-2) · [Screen 2 · region 3](#screen-2-region-3)

**Test** — Search for “pasta”, click “Easy Pasta Recipe”, inspect the preview and click Back. Repeat with a delayed preview and an unavailable preview. Check the detail page at a narrow browser width.

**Expected result** — The selected title appears beside Back, with the recipe preview spanning the width below them. Back returns to the library even while the preview loads or after it fails. The proposed waiting and failure messages appear in the preview area, the previous search and folder are retained on return, and the narrow layout places Back above the title.

Sources · Message 1 · [N3](#note-3)

## Open choices and assumptions

Is the library for one person or shared by several people? Bookmark storage and the preview format remain undecided. Proposed choices include searching titles as the user types, filtering by selected folder, retaining the search and folder when returning, and stacking sections on narrow screens. The additional loading, empty-library and failure messages and the Retry control are also proposed.

<!-- deliberator:map -->

## Discussion map

4 active session notes · 0 decisions · 3 requirement notes · 1 earlier sketch

[Open the spec](SPEC.md)

```text
How it works
╭──────────────────────────────────────╮
│ Open the library.                    │
╰──────────────────────────────────────╯
   ↓
╭──────────────────────────────────────╮
│ Search for “pasta”.                  │
╰──────────────────────────────────────╯
   ↓
╭──────────────────────────────────────╮
│ Click “Easy Pasta Recipe”.           │
╰──────────────────────────────────────╯
   ↓
╭──────────────────────────────────────╮
│ View the page preview.               │
╰──────────────────────────────────────╯
   ↓
╭──────────────────────────────────────╮
│ Click Back to return to the library. │
╰──────────────────────────────────────╯
```

**Example discussion · Message 1**

> Use conversational mode. Design a bookmarks web app with two screens. The library has a search field above a narrow folders sidebar on the left and wide bookmark list on the right. Clicking a title opens a detail page with Back and a preview. Show an empty result if no matches. Keep the example simple.

### Decisions and requirements

<a id="note-1"></a>

**N1 · requirement** — Build a simple bookmarks web app with two screens, a library and a bookmark detail page.

The user specified two screens and a simple example.

Applies to [R-001](#r-001)

_Session 1 · Message 1 · Linked in draft_

<a id="note-2"></a>

**N2 · requirement** — Place search above a narrow left folders sidebar and a wide right bookmark list.

The user specified the library layout.

Applies to [R-002](#r-002)

_Session 1 · Message 1 · Linked in draft_

<a id="note-3"></a>

**N3 · requirement** — Clicking a bookmark title opens a detail page with Back and a preview. Show an empty result when search finds no matches.

The user specified navigation and search behavior.

Applies to [R-003](#r-003), [R-004](#r-004)

_Session 1 · Message 1 · Linked in draft_

### Still open

<a id="note-4"></a>

**N4 · question** — Is this for one person managing their own bookmarks, or for people sharing a library?

The intended audience affects whether sharing features are relevant.

_Session 1 · Message 1 · For review_

## Earlier discussion sketches

These examples record how ideas evolved. They may include alternatives that were later rejected. Follow the numbered requirements and current design above when they differ.

### Message 1 · [N1](#note-1) · [N2](#note-2) · [N3](#note-3) · [N4](#note-4)

```text
Finding a saved recipe
╭─────────────────────────────────────╮
│ Open the library                    │
╰─────────────────────────────────────╯
   ↓
╭─────────────────────────────────────╮
│ Search for “pasta”                  │
╰─────────────────────────────────────╯
   ↓
╭─────────────────────────────────────╮
│ Click “Easy Pasta Recipe”           │
╰─────────────────────────────────────╯
   ↓
╭─────────────────────────────────────╮
│ View the page preview               │
╰─────────────────────────────────────╯
   ↓
╭─────────────────────────────────────╮
│ Click Back to return to the library │
╰─────────────────────────────────────╯
```

<!-- /deliberator:map -->
