# Third-party notices

The packages StatCast ships keep their own licenses. As of the clean slate (Dec 1, 2026), nothing sent to the browser needs a notice here: the browser code is React, Next.js, Base UI, shadcn's `cn`, `class-variance-authority`, lucide icons and the engine's two matching libraries (`double-metaphone`, `fastest-levenshtein`), under MIT, ISC or Apache-2.0, and none of them ships a NOTICE file.

The two entries this file used to hold went with the code that used them:

- `heic-to` (LGPL-3.0), which turned iPhone photos into JPEGs during an upload. Add its row back if the rebuild uses it again.
- The SecLists common-password list (MIT), which the password check used.

On the server only, Next.js's image optimizer can load `sharp`, whose `libvips` binary is LGPL-3.0-or-later. It is loaded as its own unmodified library, as Next.js ships it.

Not legal advice: a lawyer should confirm what these licenses ask of a web app.
