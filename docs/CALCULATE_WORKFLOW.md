# Calculate my system

The final assessment step combines electricity-price confirmation, saving and server calculation in **Calculate my system**. Tariff evidence remains required and server validated. Editing prices or the source resets its confirmation. Controlled evidence fields remain available after a submission error.

New or changed inputs create an append-only assumption version. Saving its input snapshot, preview, authoritative run, daily/monthly quota reservations, audit events and durable queue job happens in one transaction. A quota/storage failure rolls back the whole new assessment/version. Identical saved inputs reuse the existing assumption set and active/completed run; repeated or concurrent clicks do not create an extra job or quota charge. Changing tariff review evidence can require a new run against the same assumption version. Failed/cancelled runs can be retried explicitly, using the existing attempt and quota rules.

Calculations start after the response through the existing leased worker. QStash delivery and direct recovery compete for the same lease. Existing backoff, reconciliation and execution deadlines continue to apply. A customer can navigate away without cancelling the durable job. Inline development also uses after-response execution rather than blocking the form until completion.

The progress URL identifies the requested run and is organization/scenario fenced. It refreshes while visible and opens that run's engineering results when it succeeds. Failed or cancelled runs stop polling and offer an assessment/retry link. Returning later through Projects exposes the completed server result. Project summaries/cards use completed authoritative runs for the active assumption version; older runs and previews remain in history. Progress uses the stored equipment snapshot so an unrelated live catalog incident cannot hide the requested run.

Browser estimates remain available while editing. Changed inputs are marked as needing recalculation. Physical inverter configuration, uploads/scanning and provider integrations retain their existing independent requirements.

No migration or new environment variable is needed. Existing calculation allowances and background-job configuration apply. The assessment routes allow 60 seconds for after-response worker recovery. Deployment verification should test a disposable workspace: new calculation, double submission, unchanged inputs at quota exhaustion, completion navigation, changed-input version, provider retry, cancellation and returning after leaving the page.
