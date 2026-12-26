# UC-02 Try the demo

| | |
| --- | --- |
| Primary actor | Visitor |
| Supporting actors | None |
| Goal | Judge the product without an account. |
| Trigger | A visitor chooses the demo on the sign-in page. |

## Preconditions
- None.

## Main success scenario
1. The visitor opens the demo from the sign-in page (`/demo`).
2. Kontor opens it without a sign-in and runs in the browser on built-in fictional data.
3. The visitor browses the pages.

## Extensions
- 1a. On an instance running in demo mode, the demo button starts a two-hour server session as a read-only viewer; with no viewer set up it reports that the demo is unavailable.
- 3a. The visitor tries to save or send something: refused.
- 3b. The visitor opens a screen with no demo data: Kontor says it is not part of the demo.

## Postconditions
- Success: The visitor has seen the product.
- Failure: Nothing changes.

## Business rules
- The demo saves nothing in the workspace; only the feedback endpoint accepts a submission without sign-in.

## Traceability
- Screens: `/demo`
- API: `POST /api/auth/demo` (demo-mode instance only)
- Tests: `application/tests/auth/`
