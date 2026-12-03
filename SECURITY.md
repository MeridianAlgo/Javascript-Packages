# Security Policy

## Supported versions

Security fixes go into the latest 3.x release. Older minor versions are not patched; upgrade to the newest 3.x.

| Version | Supported |
| ------- | --------- |
| 3.x (latest minor) | Yes |
| < 3.0   | No |

## Reporting a vulnerability

Report vulnerabilities privately through GitHub:
[Security > Report a vulnerability](https://github.com/MeridianAlgo/Javascript-Packages/security/advisories/new).
Do not open a public issue.

Include:

- the affected function or file and the version you tested,
- steps or a snippet that reproduces the problem,
- what an attacker could do with it.

We aim to acknowledge reports within a few days and will keep you updated until a fix is released.

## Scope

MeridianAlgo is a computation library. The main risk areas are:

- the data adapters (`YahooAdapter`, `PolygonAdapter`, `BinanceAdapter`, `AlpacaAdapter`), which make network requests with credentials you supply;
- the CSV reader and the `meridianalgo` CLI, which read local files;
- the runtime dependencies (`commander`, `tslib`, `yahoo-finance2`).

Numerical results are provided as-is and are not investment advice; see [docs/DISCLAIMER.md](docs/DISCLAIMER.md).
