// Runs before every test file: adds handy matchers like toBeDisabled / toBeInTheDocument,
// and cleans the fake page between tests so one test can't leak into the next.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())
