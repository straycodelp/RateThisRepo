# Tests

Vitest unit tests, in `tests/unit`, mirroring the `src` layout. `tests/setup.ts` resets
WXT's fake browser before each test and silences the logging utilities.

```bash
pnpm test                                        # all tests
pnpm test tests/unit/utils/score-calculator.test.ts
pnpm test:coverage
```

CI runs the tests with coverage on every pull request and on pushes to `main` and `develop`.

## Conventions

- Scoring, metrics, cache and insight rules are pure functions: test them with plain inputs.
- GitHub API calls are mocked; no test calls the network.
- Mock WXT modules before importing the component under test. `vi.mock()` is hoisted, so
  define the values it uses before the call.
- Clean up listeners, watchers and mounted UI in each test.

## Golden scores (`tests/unit/golden`)

`fixtures/` holds snapshots of real repositories (contributor logins anonymized, bots kept).
`scores.test.ts` scores each one offline and compares score, categories, indicators and insights
with `__snapshots__/scores.test.ts.snap`, so a scoring change shows as a readable diff. After an
intended change, review the diff and run `pnpm test -u`.

To record the fixtures again (list in `repos.json`), with a token for exact GraphQL data:

```bash
RTR_RECORD=1 RTR_TOKEN=<token> pnpm exec vitest run tests/unit/golden/record.test.ts
```

## Utilities (`tests/unit/utils/test-utils.ts`)

```typescript
const ui = getPrivateMember(component, 'ui');   // read a private member
setPrivateMember(component, 'ui', mockUi);      // replace a private member
const { mockShadowHost, mockShadowUi } = createShadowUiMock();
const { mockBody, mockCreateElement } = setupDomMocks();
```

Logging is mocked globally; assert on it when needed:

```typescript
import { errorLog } from '@/utils/debug';

expect(errorLog).toHaveBeenCalledWith('ui', 'Cannot set data: Invalid data provided');
```
