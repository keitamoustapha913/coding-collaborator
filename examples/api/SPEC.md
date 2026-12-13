# Specification

## Where we are going

A program needs to check whether a library has a book using its ISBN. The current lookup process is unspecified. The goal is to provide a backend API that returns the book when found and a clear 404 response when missing, so other programs can check the catalog automatically.

## Worked example

Using the proposed request format, a program sends GET /books/9780140328721. If the catalog contains the book, the API returns 200 OK with {"title":"Matilda","author":"Roald Dahl","isbn":"9780140328721"}. If the book is absent, it returns 404 Not Found with the proposed body {"message":"Book not found"}.

## Scope and limits

The service supports looking up a single library book by ISBN. Its users are programs that call the API. The specific program that will use it remains open. The scope excludes a user interface, catalog editing and searches by title or author. The catalog source and request and response formats have yet to be confirmed.

## Architecture and data flow

```mermaid
flowchart TD
  C1["Calling program"]
  C2["Book API"]
  C3["Library catalog"]
  C1 -->|"1. The program sends an ISBN for lookup. The proposed…"| C2
  C2 -->|"2. The API searches the catalog for a record matching…"| C3
  C3 -->|"3. The catalog returns the matching book or indicates that…"| C2
  C2 -->|"4. When a match exists, the API returns HTTP 200…"| C1
  C2 -->|"5. When the catalog confirms that the book is missing,…"| C1
```

| Step | From | What happens | To | Requirements |
| --- | --- | --- | --- | --- |
| <a id="flow-1"></a>1 | Calling program | The program sends an ISBN for lookup. The proposed request is GET /books/{isbn}. | Book API | [R-001](#r-001), [R-002](#r-002) |
| <a id="flow-2"></a>2 | Book API | The API searches the catalog for a record matching the supplied ISBN. | Library catalog | [R-001](#r-001) |
| <a id="flow-3"></a>3 | Library catalog | The catalog returns the matching book or indicates that no matching record exists. | Book API | [R-001](#r-001), [R-003](#r-003) |
| <a id="flow-4"></a>4 | Book API | When a match exists, the API returns HTTP 200 with the book details. | Calling program | [R-002](#r-002), [R-003](#r-003) |
| <a id="flow-5"></a>5 | Book API | When the catalog confirms that the book is missing, the API returns HTTP 404. | Calling program | [R-002](#r-002), [R-003](#r-003) |

## R-001

The API must look up a library book using its ISBN.

**See also** — [Flow 1](#flow-1) · [Flow 2](#flow-2) · [Flow 3](#flow-3)

**Acceptance check** — Prepare a catalog containing two books with different ISBNs. Request each ISBN separately.

**Expected result** — Each lookup returns the record matching the requested ISBN.

Sources · Message 1 · [N1](#note-1)

## R-002

The service must operate entirely through a backend API without a user interface.

**See also** — [Flow 1](#flow-1) · [Flow 4](#flow-4) · [Flow 5](#flow-5)

**Acceptance check** — Start the service and perform a lookup using an HTTP client. Check the delivered service for user-facing screens.

**Expected result** — The lookup completes through the API without opening or requiring a screen. The service provides no user interface.

Sources · Message 1 · [N2](#note-2)

## R-003

The API must return HTTP 200 with the matching book when found and HTTP 404 when the book is missing.

**See also** — [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Flow 5](#flow-5)

**Acceptance check** — Request an ISBN known to exist in the catalog, then request a valid ISBN known to be absent.

**Expected result** — The first response has status 200 and contains the matching book. The second has status 404 and contains no book record.

Sources · Message 1 · [N3](#note-3)

## Open choices and assumptions

Which program will use the API, and which book details does it need? Which catalog will supply the records? The proposed endpoint is GET /books/{isbn}, with JSON responses containing the title, author and ISBN when found. Handling invalid ISBNs and catalog outages remains unspecified.

<!-- deliberator:map -->

## Discussion map

5 active session notes · 0 decisions · 2 requirement notes · 1 earlier sketch

[Open the blueprint](BLUEPRINT.md)

```text
How it works
╭──────────────────────────────────────────────╮
│ Send an ISBN to the API.                     │
╰──────────────────────────────────────────────╯
   ↓
╭──────────────────────────────────────────────╮
│ Search the library catalog.                  │
╰──────────────────────────────────────────────╯
   ↓
╭──────────────────────────────────────────────╮
│ Receive 200 with the book or 404 if missing. │
╰──────────────────────────────────────────────╯
```

**Example discussion · Message 1**

> Use conversational mode. A backend-only API for looking up library books by ISBN. No UI. Return 200 with the book or 404 for a missing book. Show me a brief example.

### Decisions and requirements

<a id="note-1"></a>

**N1 · requirement** — Look up library books by ISBN.

The user specified the main purpose of the service.

Applies to [R-001](#r-001)

_Session 1 · Message 1 · Linked in draft_

<a id="note-2"></a>

**N2 · constraint** — Backend only, with no user interface.

The user explicitly excluded a user interface.

Applies to [R-002](#r-002)

_Session 1 · Message 1 · Linked in draft_

<a id="note-3"></a>

**N3 · requirement** — Return 200 with the book when found and 404 when missing.

The user specified both response outcomes.

Applies to [R-003](#r-003)

_Session 1 · Message 1 · Linked in draft_

### Still open

<a id="note-5"></a>

**N5 · question** — Who will use this service, for example an existing library management program?

The intended consumer may determine which book details are needed.

_Session 1 · Message 1 · For review_

### Other ideas and consequences

<a id="note-4"></a>

**N4 · alternative** — Use GET /books/{isbn} and return book details as JSON.

Proposed example of the request and response format.

_Session 1 · Message 1 · For review_

## Earlier discussion sketches

These examples record how ideas evolved. They may include alternatives that were later rejected. Follow the numbered requirements and current design above when they differ.

### Message 1 · [N1](#note-1) · [N2](#note-2) · [N3](#note-3) · [N4](#note-4) · [N5](#note-5)

```text
Looking up a library book
╭─────────────────────────────╮
│ Receive an ISBN             │
╰─────────────────────────────╯
   ↓
╭─────────────────────────────╮
│ Search the library catalog  │
╰─────────────────────────────╯
   ↓
╭─────────────────────────────╮
│ Is the book in the catalog? │
╰─────────────────────────────╯
   ├─ Yes — return 200 with book details → Return 200 with book details
   └─ No — return 404 → Return 404
```

<!-- /deliberator:map -->
