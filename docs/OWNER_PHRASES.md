# Owner-approved phrases

`backend/phrases/owner_approved.json` lists whole phrases the project owner gave and approved, such as greetings. Translate
shows them before anything else, marked **Approved phrase · Verified**. They go live with the app, without a data release.

- A phrase matches only when it is the whole text (or a whole sentence, when the model translates a longer text sentence by
  sentence). Case, spacing and end punctuation do not matter.
- The first Zomi text is the one shown. The others are listed under other matches.
- An approved phrase is used in place of the experimental model, and is never labelled as machine translation.

## Adding one

Add an entry with the owner's own words, `approved_by` (the owner's code) and `approved_on`. Only the owner approves
([GOVERNANCE.md](GOVERNANCE.md)): never add machine output, a guess, or a spelling the owner has not confirmed. Tests refuse
an entry without an approval, and an English text that is already listed.

Permissions stay default-deny for outside AI and paid use ([RIGHTS_POLICY.md](RIGHTS_POLICY.md)): approving a wording is not
a rights decision. The list is not training data.
