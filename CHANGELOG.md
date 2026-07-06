# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-07-05

### Added

- Initial release.
- `Featurable` client with configurable API key, base URL, timeout, and retries.
- `widgets.retrieve(uuid)` to fetch a widget and its reviews.
- Typed error hierarchy (`FeaturableError`, `APIError` and subclasses,
  `APIConnectionError`, `APITimeoutError`).
- Automatic retries with exponential backoff for transient failures, honoring
  the `Retry-After` header.

[unreleased]: https://github.com/featurable/featurable-node/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/featurable/featurable-node/releases/tag/v0.1.0
