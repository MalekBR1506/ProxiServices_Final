# Patches for Imen

Patches for files of the booking and sign-up screens, written by Malek so that Imen can review them
before they go into the pull requests. They are files only: nothing here is applied or compiled.

| File                                 | For PR | What it does                                                                                        |
| ------------------------------------ | ------ | --------------------------------------------------------------------------------------------------- |
| `135-final-price-for-imen.patch`     | #135   | "Terminer" asks for the final price with `FinalPriceSheet`                                          |
| `153-estimate-wiring-for-imen.patch` | #153   | "Accepter" opens `EstimateSheet`, the client confirms the estimate, "Démarrer" waits for the client |
| `151-signup-terms-for-imen.patch`    | #151   | The sign-up screen sends `acceptTerms` (checkbox with the terms)                                    |
| `132-tappable-cards-for-imen.patch`  | #132   | `BookingRow` and `RequestCard` with `DetailFooter`, notification and report rows tappable           |

Apply one on a branch of the matching PR: `git apply --check docs/patches/<file>` and then `git apply docs/patches/<file>`.
