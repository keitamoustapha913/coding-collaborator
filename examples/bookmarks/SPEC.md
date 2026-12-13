# Specification

## Where we are going

People need a simple way to find and revisit saved websites. The bookmarks web app gives them a searchable library and a detail page where they can preview a saved website before returning to the library.

## Worked example

You open the library and search for “pasta”. The bookmark list shows “Easy Pasta Recipe”. You click its title, view the page preview, then click Back to return to the library.

## Scope and limits

The app has two screens for people browsing saved bookmarks. It covers finding bookmarks, viewing a preview and returning to the library. Adding, editing and deleting bookmarks, managing folders, signing in and sharing are outside this specification. The source of saved bookmarks and the preview format remain undecided.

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

Provide a simple bookmarks web app with exactly two screens, the library and the bookmark detail page.

**See also** — [Flow 1](#flow-1) · [Flow 7](#flow-7) · [Flow 11](#flow-11) · [Screen 1 · region 3](#screen-1-region-3) · [Screen 2 · region 1](#screen-2-region-1)

**Acceptance check** — Open the app, visit a bookmark detail page and return to the library.

**Expected result** — The journey uses only the library and bookmark detail screens.

Sources · Message 1 · [N1](#note-1)

## R-002

Place the search field above both library columns. Show folders in a narrow left sidebar and bookmarks in a wider list on the right.

**See also** — [Flow 1](#flow-1) · [Flow 2](#flow-2) · [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Screen 1 · region 1](#screen-1-region-1) · [Screen 1 · region 2](#screen-1-region-2) · [Screen 1 · region 3](#screen-1-region-3)

**Acceptance check** — Open the library on a desktop with several folders and bookmarks available.

**Expected result** — The search field appears above both columns. The folders occupy less width than the bookmark list.

Sources · Message 1 · [N2](#note-2)

## R-003

Show matching bookmarks when the user searches. Display an empty result when nothing matches.

**See also** — [Flow 2](#flow-2) · [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Flow 5](#flow-5) · [Flow 6](#flow-6) · [Screen 1 · region 1](#screen-1-region-1) · [Screen 1 · region 3](#screen-1-region-3)

**Acceptance check** — Search for “pasta” in a library containing “Easy Pasta Recipe”, then replace the query with a term that matches nothing and clear it.

**Expected result** — The recipe appears for “pasta”. The unmatched search displays “No bookmarks found.” in place of the list. Clearing the search restores the available bookmarks.

Sources · Message 1 · [N3](#note-3)

## R-004

Make each bookmark title open its detail page. Show a preview of the selected website and a Back button that returns to the library.

**See also** — [Flow 7](#flow-7) · [Flow 8](#flow-8) · [Flow 9](#flow-9) · [Flow 10](#flow-10) · [Flow 11](#flow-11) · [Screen 1 · region 3](#screen-1-region-3) · [Screen 2 · region 1](#screen-2-region-1) · [Screen 2 · region 2](#screen-2-region-2) · [Screen 2 · region 3](#screen-2-region-3)

**Acceptance check** — Click “Easy Pasta Recipe”, inspect the preview and click Back.

**Expected result** — The detail page shows the selected recipe’s preview and a visible Back button. Clicking Back returns to the library.

Sources · Message 1 · [N3](#note-3)

## Open choices and assumptions

Is the library for one person or shared by several people? Proposed choices are to search bookmark titles, let folder selection filter the list, preserve the search and selected folder when returning, and stack folders above bookmarks on small screens. The preview format and bookmark storage still need a decision.

<!-- deliberator:map -->

## Discussion map

4 active session notes · 0 decisions · 3 requirement notes · 1 earlier sketch

[Open the blueprint](BLUEPRINT.md)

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
