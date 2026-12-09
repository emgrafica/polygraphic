# POLYGRAPHIC customer journey check

Tested on the live https://polygraphic.app deployment on 9 December 2026 using a fresh synthetic customer and Resend’s designated `delivered+…@resend.dev` test recipient. No customer accounts or customer stories were modified. Delivery events are Resend simulations; a real external mailbox was not used.

| Step                     | Observed result                                                               |
| ------------------------ | ----------------------------------------------------------------------------- |
| Public library           | Accessible while signed out; all 12 stories visible.                          |
| Public demo              | Opens without an account; navigation advanced from slide 1 to 2.              |
| Email sign-up            | Creates an account and shows the verification-email confirmation.             |
| Verification email       | Resend records Delivered; sender is accounts@polygraphic.app.                 |
| Follow verification link | Confirmation form opens; submitting shows Email verified in account settings. |
| Request password reset   | Shows the generic inbox message; Resend records Delivered.                    |
| Follow reset link        | New-password and confirmation fields open.                                    |
| Reset password           | Completes and returns to sign-in.                                             |
| Original password        | Rejected with the generic incorrect-credentials error.                        |
| New password             | Signs in successfully.                                                        |
| Create private story     | Blank story creates a two-slide private draft.                                |
| Edit and save            | Slide heading, body and speaker notes save successfully.                      |
| Reload and reopen        | Draft, edited content and speaker notes remain intact.                        |
| Launch presentation      | Saved heading and body render in the reveal.js player.                        |
| Navigate slides          | Advances from 1 / 2 to 2 / 2.                                                 |

The test found that a verification/reset URL changing only the fragment of an already-open library tab did not open the email form. The hash-change handler now processes these links using the existing initialization and fragment-clearing flow. New-tab email navigation already passed. After publication, both verification and reset forms opened correctly in the existing tab, and the bearer fragments were cleared. Reusing the already-consumed links was rejected.

The test story remains private and was never published. Final anonymous checks passed: the homepage, library and demo returned 200; private story listing returned 401; billing checkout returned 403 with “Stripe is disabled during testing.” Email readiness was true and billing readiness false. After sign-out, reopening the private presentation displayed “Story not found.” The synthetic customer was signed out at the end of testing.
