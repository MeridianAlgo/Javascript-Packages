# Developer Setup

This guide is for developers who want to build, test, or contribute to the MeridianAlgo source code.

## Prerequisites

- **Node.js**: Version 18.0.0 or higher.
- **npm** (the repository ships a `package-lock.json`).

## Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/MeridianAlgo/Javascript-Packages.git
cd Javascript-Packages
npm ci
```

## Build Process

MeridianAlgo is written in TypeScript. To compile the project to JavaScript:

```bash
npm run build
```

This will:
1. Clear the `dist` directory.
2. Compile TypeScript files using `tsc`.
3. Resolve path aliases using `tsc-alias`.

## Running Tests

We use **Jest** for all unit and integration tests.

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage
```

## Type checking

`npm run typecheck` type-checks `src/`, `tests/` and `examples/`. `npm run check` runs lint, type checking and the test suite, which is what CI runs on every push.

## Linting

To ensure code quality and consistency:

```bash
# Run ESLint
npm run lint

# Automatically fix linting issues
npm run lint:fix
```

## Running Examples

There are several built-in examples in the `examples/` directory to demonstrate functionality:

```bash
# Basic backtest demo
npm run example:basic

# Advanced features (ML, etc.)
npm run example:advanced

# Risk management demo
npm run example:risk
```

## Project Structure

- `src/`: Core library source code.
- `dist/`: Compiled JavaScript output.
- `examples/`: Reference implementations for users.
- `docs/`: Markdown-based documentation.
