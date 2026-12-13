# Technical blueprint

## Where we are going

A program needs to check whether a library has a book using its ISBN. The current lookup process is unspecified. The proposed design connects a backend API to the library catalog so programs can retrieve matching books automatically and distinguish missing books from successful lookups.

## Worked example

Using the proposed endpoint, a program sends GET /books/9780140328721. The API searches the catalog for that ISBN. If found, it returns 200 OK with {"title":"Matilda","author":"Roald Dahl","isbn":"9780140328721"}. If missing, it returns 404 Not Found with the proposed body {"message":"Book not found"}.

## Design and build order

The design has three components. The calling program sends an ISBN to the Book API. The API passes it to a catalog lookup function. The library catalog returns a matching record, confirms that no record exists or reports a failure. The API converts the result into an HTTP response.

Keep the catalog lookup function separate from HTTP handling so the catalog source can change without rewriting the endpoint. A direct catalog lookup keeps the implementation simple, although response times depend on catalog availability and speed.

A catalog failure could incorrectly appear to callers as a missing book. Keep failures separate from confirmed missing records. The proposed approach returns HTTP 503 when the catalog is unavailable and HTTP 400 for invalid ISBNs. Both choices remain open.

Build the catalog lookup function first using sample records. Then connect the backend endpoint, implement response handling and test each outcome. Finally, connect the selected library catalog and repeat the tests against it.

The service has no screens. Catalog editing and searches by title or author are outside scope.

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

**Required behavior** — The API must look up a library book using its ISBN.

Implement a catalog lookup function that accepts one ISBN as text and searches for a matching ISBN in the library catalog. Preserve leading zeros. Return the matching record, a confirmed missing result or a separate catalog failure. Keep catalog-specific queries inside this function.

**See also** — [Flow 1](#flow-1) · [Flow 2](#flow-2) · [Flow 3](#flow-3)

**Test** — Load two sample books with different ISBNs into a test catalog. Call the lookup function separately with each ISBN.

**Expected result** — Each call returns the record whose ISBN matches the supplied value. Neither call returns the other book.

Sources · Message 1 · [N1](#note-1)

## R-002

**Required behavior** — The service must operate entirely through a backend API without a user interface.

Implement an HTTP request handler in the backend service. The proposed route is GET /books/{isbn}. Extract the ISBN from the request, pass it to the catalog lookup function and send the result directly to the calling program. Include no frontend application, page templates or user-facing screens.

**See also** — [Flow 1](#flow-1) · [Flow 4](#flow-4) · [Flow 5](#flow-5)

**Test** — Start the backend service and request a known ISBN using an HTTP client. Inspect the deployed service for user-facing pages and frontend components.

**Expected result** — The HTTP client receives the lookup result directly. The service runs without a browser or frontend application and provides no user interface.

Sources · Message 1 · [N2](#note-2) · [N4](#note-4)

## R-003

**Required behavior** — The API must return HTTP 200 with the matching book when found and HTTP 404 when the book is missing.

Map a matching catalog record to HTTP 200 with the book details. Map a confirmed missing result to HTTP 404 without a book record. The proposed JSON format includes title, author and ISBN for successful lookups and a short message for missing books. Handle catalog failures separately so they cannot produce a false 404.

**See also** — [Flow 3](#flow-3) · [Flow 4](#flow-4) · [Flow 5](#flow-5)

**Test** — Request a known book, request a valid ISBN absent from the catalog, then simulate a catalog outage and repeat the first request.

**Expected result** — The known book returns HTTP 200 with its matching details. The absent book returns HTTP 404 without a book record. The outage produces a separate failure response, proposed as HTTP 503, and never reports the book as missing.

Sources · Message 1 · [N3](#note-3) · [N4](#note-4)

## Open choices and assumptions

Which program will call the API, and which book details does it need? Which library catalog will supply the records? The proposed endpoint is GET /books/{isbn}, with JSON responses containing the title, author and ISBN. Supported ISBN formats and validation rules remain open. HTTP 400 for invalid input and HTTP 503 for catalog outages are proposed choices.

<!-- deliberator:map -->

## Discussion map

5 active session notes · 0 decisions · 2 requirement notes · 1 earlier sketch

[Open the spec](SPEC.md)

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

Applies to [R-002](#r-002), [R-003](#r-003)

_Session 1 · Message 1 · Linked in draft_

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
