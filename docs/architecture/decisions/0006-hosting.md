# 0006: Host the application on AWS and keep the domain where it is

Status: accepted, applies from stage 09

## Context

All features are built and checked locally first. After that the application needs permanent Node.js and Python processes,
PostgreSQL, Redis, WebSocket connections, photo storage and a queue. The owner already has a shared hosting plan and a domain
at ukraine.com.ua. Its [shared hosting](https://www.ukraine.com.ua/wiki/hosting/general/supported-technologies/) is made for PHP and MySQL and
accepts only compiled static files of JavaScript applications. Node.js and Python belong to its business hosting.

## Decision

- The whole application runs on one AWS server in Docker, with S3 for photos and backups and SQS for recognition jobs.
- The domain and its DNS stay at ukraine.com.ua. A subdomain has an A record with the fixed address of the server.
- The public demo gets its own subdomain and its own data.
- HTTPS certificates are issued on the server.

## Alternatives

- The web app on the current hosting and the API on AWS. The web app needs a Node.js server for the language of the first response.
  Two origins would also complicate sign-in and deployment.
- Business hosting at ukraine.com.ua. It costs extra, and AWS is one of the learning goals.
- Moving DNS to AWS Route 53. It works, but adds a cost and a migration without a benefit for one or two records.

## Consequences

- The hosting plan is not needed for this project. Only the domain registration and DNS are.
- Other sites may use subdomains of the same domain, so session cookies must be bound to the exact host and never set for the whole domain.
- When a server is removed, its DNS record is removed first. Otherwise the subdomain points to an address that someone else can receive.
- If the server address changes, the record is changed by hand. A short TTL is set before a planned move.
