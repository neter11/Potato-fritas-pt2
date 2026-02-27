Update the current “Database Line Filter” project to allow comparing two sets of files:

Old Database – files previously processed and stored

New Database – newly uploaded files to check against the old

The system should return only the lines from the new database that are not present in the old database.

Behavior Requirements

Maintain ALL existing features:

Deduplication (always active)

Country filter

Mails filter

Last 3 Months filter

Download TXT

Line format preserved exactly

Multiple filters combinable

Add two separate upload sections:

Old Database (files already stored)

New Database (files to check)

Combine all lines in the old database and deduplicate internally.

Compare new database lines against the old database lines:

Keep only lines from new database that are NOT present in old database

Deduplicate the new database internally before comparison

After comparison, apply all filters (Country, Mails, Last 3 Months) on the resulting new unique lines.

Display and allow download of the final filtered lines.

UI / UX

Add two sections in the main interface:

“Upload Old Database”

“Upload New Database”

Keep theme: black background + green details

Allow drag & drop or file select for each section

Update Advanced Filters to apply only to the new database lines that are not in old database

Update statistics panel to show:

Total lines in new database

Total lines in old database

Duplicates removed in new database

Lines excluded because they exist in old database

Lines after filters (final lines)

Processing Logic

Read all files from Old Database, merge all lines, trim spaces, remove empty lines, deduplicate.

Read all files from New Database, merge all lines, trim spaces, remove empty lines, deduplicate.

Compare new database lines against old database lines:

Keep only new lines that are not in old database

Apply all filters (Country, Mails, Last 3 Months) to the remaining new lines

Display in preview and allow download in TXT

Notes for Implementation

Line comparison must consider full line string, no trimming or reformatting.

Keep the original line text intact for display and download.

Filters must work exactly like before.

Deduplication must always happen before comparison and before applying filters.

Ensure performance: support large databases (50k+ lines in old or new files).

Example Flow

Upload old database: old1.txt, old2.txt

Upload new database: new1.txt, new2.txt

System merges old database lines → deduplicate

System merges new database lines → deduplicate

Remove any new lines that exist in old database

Apply filters (Country, Mails >= X, Last 3 Months)

Display only new unique + filtered lines

Allow download of the TXT

Output / Download

The downloaded TXT should contain only new lines not present in old database, already filtered.

Original line formatting must remain exactly as uploaded.

File encoding UTF-8.