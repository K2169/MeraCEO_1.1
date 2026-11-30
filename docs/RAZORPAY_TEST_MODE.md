# Razorpay staging test mode

The app supports a narrow test checkout for an accepted consultation. It is not a production pricing or settlement flow.

Configure these variables on the API service only:

- `APP_ENV=staging`
- `RAZORPAY_TEST_API_KEY` (must start with `rzp_test_`)
- `RAZORPAY_TEST_SECRET`
- `RAZORPAY_TEST_AMOUNT_PAISE` (optional; defaults to `100`, or ₹1.00)

The mobile app receives only the public test key ID and server-created order details. The API sets the amount, verifies the checkout HMAC, fetches the payment from Razorpay, and marks payment as paid only after Razorpay reports it as captured. Returning to the payment screen also reconciles the order with Razorpay if checkout was backgrounded.

The temporary amount is not derived from the professional's fee band and must not be treated as a commercial price. Live keys do not enable this flow. Refunds, tax, invoices, payouts, production webhooks and business pricing decisions are not included.
