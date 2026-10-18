/**
 * Test script to send a verification email via Resend API.
 *
 * Usage:
 *   node scripts/send-test-email.mjs <RESEND_API_KEY> [to_email]
 * Or set RESEND_API_KEY in your .env.local:
 *   node --env-file=.env.local scripts/send-test-email.mjs
 */
const apiKey = (process.argv[2] && !process.argv[2].includes("@")) 
  ? process.argv[2] 
  : process.env.RESEND_API_KEY;

const toEmail = process.argv.find(arg => arg.includes("@")) 
  || process.env.TEST_EMAIL_TO 
  || "info@rauell.systems";

const fromEmail = process.env.EMAIL_FROM || "onboarding@resend.dev";

if (!apiKey || apiKey === "re_xxxxxxxxx") {
  console.error("\x1b[31m%s\x1b[0m", "Error: Missing valid Resend API key.");
  console.log("\nPlease provide your real Resend API key:");
  console.log("  node scripts/send-test-email.mjs re_your_actual_key");
  console.log("Or add it to .env.local:");
  console.log("  RESEND_API_KEY=re_your_actual_key\n");
  process.exit(1);
}

async function main() {
  console.log(`Sending test email via Resend...`);
  console.log(`  From: ${fromEmail}`);
  console.log(`  To:   ${toEmail}`);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject: "Hello World",
      html: "<p>Congrats on sending your <strong>first email</strong>!</p>",
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("\x1b[31m%s\x1b[0m", "Resend API returned an error:", data);
    process.exit(1);
  }

  console.log("\x1b[32m%s\x1b[0m", `Email sent successfully! Message ID: ${data.id}`);
}

main().catch((err) => {
  console.error("Execution failed:", err);
  process.exit(1);
});
