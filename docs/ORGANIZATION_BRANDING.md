# Organization logos

Owners and administrators can choose a PNG or JPG in Organization details,
preview it and save it with the other brand settings. The optional public logo
link remains available under "Use a logo link instead". A selected file takes
priority; "Remove current logo" clears either kind of saved logo.

Uploads are limited to 2 MB and four million input pixels. The server verifies
the decoded format, rejects animated and invalid images, corrects orientation,
and resizes within 400 by 400 pixels without stretching or enlarging. Only a
freshly encoded PNG is retained; original metadata and files are discarded.
The saved PNG is limited to 256 KB and stored as a data URL in the existing
organization branding record. It follows the organization's access and erasure
rules, and requires neither public blob storage nor a database migration.

Uploaded logos appear on the proposal preview and are embedded in Word and PDF
covers with the same proportions. Export generation never fetches a remote
logo URL. Existing URL-based logos remain selectable in settings; uploading the
image is the supported way to embed it into downloadable proposals.

Next's bundled Sharp dependency processes the images on the server. Do not omit
optional native dependencies during installation. The server-action body limit
is 3 MB to allow a 2 MB image and form fields; Next's origin protection remains
enabled. Server validation and administrator authorization are still required.
