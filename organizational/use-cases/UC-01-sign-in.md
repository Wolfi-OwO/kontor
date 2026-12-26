# UC-01 Sign in

| | |
| --- | --- |
| Primary actor | Owner |
| Supporting actors | Google, GitHub or Microsoft |
| Goal | Reach the private workspace. |
| Trigger | The owner opens Kontor without a session. |

## Preconditions
- An owner account exists.

## Main success scenario
1. The owner enters email and password.
2. Kontor checks the credentials.
3. Kontor starts a session of 14 days in an httpOnly cookie and issues a CSRF token.
4. The dashboard opens.

## Extensions
- 1a. The owner picks an external provider. A known identity signs in. An unknown one is linked only if its email is verified and on the allow list; otherwise the sign-in page shows an error and the denial is audited.
- 2a. Wrong email or password: the same message is shown for both, so nothing is revealed about which was wrong.
- 2b. More than 10 attempts in 15 minutes: further attempts are refused.

## Postconditions
- Success: A session exists for the owner.
- Failure: No session is created.

## Business rules
- Every write needs the CSRF token.
- On the demo instance password sign-in is switched off.

## Traceability
- Screens: `/`
- API: `POST /api/auth/login`, `GET /api/auth/oauth/:provider`
- Tests: `application/tests/auth/`
