/**
 * Subscription: free + Pro. Payment is SANDBOXED here — no card number ever
 * touches the server. A real deployment swaps `activate` for a Razorpay/UPI
 * webhook that verifies the signature and then calls the same activation code.
 */
import { api, badRequest, withUser } from "@/lib/api";
import { all, get, now, run, uid, addDaysDate, today, setFlag } from "@/lib/db";

export const dynamic = "force-dynamic";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price: 0,
    period: "forever",
    tagline: "Everything you need to start",
    features: [
      "1 exam, 1 study plan",
      "12 AI actions a day",
      "Unlimited practice questions",
      "Flashcards with spaced repetition",
      "2 full mock tests a week",
      "Progress analytics (30 days)",
    ],
    limits: { aiPerDay: 12, mocksPerWeek: 2, materials: 10 },
  },
  {
    id: "pro-monthly",
    name: "Pro · Monthly",
    price: 29900,
    period: "month",
    tagline: "For the last 3 months before the exam",
    features: [
      "Unlimited AI actions",
      "Unlimited materials and flashcards",
      "All mock tests, all papers",
      "Answer-writing feedback",
      "Mentor progress link",
      "Offline downloads + low-data mode",
      "Full analytics history",
    ],
    limits: { aiPerDay: 5000, mocksPerWeek: 999, materials: 9999 },
    badge: "Most popular",
  },
  {
    id: "pro-yearly",
    name: "Pro · Yearly",
    price: 199900,
    period: "year",
    tagline: "Two months free",
    features: [
      "Everything in Pro Monthly",
      "Priority question review",
      "Early access to new exam packs",
      "Year-round plan re-tuning",
    ],
    limits: { aiPerDay: 5000, mocksPerWeek: 999, materials: 9999 },
    badge: "Best value",
  },
];

export async function GET() {
  return api(() =>
    withUser(async (user) => {
      const sub = await get<any>(
        "SELECT * FROM subscriptions WHERE user_id=? ORDER BY started_at DESC LIMIT 1",
        user.id,
      );
      const invoices = await all<any>(
        "SELECT id, plan, status, provider, amount, started_at, expires_at FROM subscriptions WHERE user_id=? ORDER BY started_at DESC LIMIT 12",
        user.id,
      );
      const paymentMode = (await get<{ value: string }>("SELECT value FROM flags WHERE key='payments'"))?.value ?? "sandbox";
      return {
        plans: PLANS,
        current: {
          plan: user.plan,
          status: sub?.status ?? "active",
          renewsAt: sub?.expires_at ?? null,
          provider: sub?.provider ?? null,
        },
        invoices,
        paymentMode,
        note:
          paymentMode === "sandbox"
            ? "Payments are in sandbox mode: nothing is charged. UPI and card flows are simulated so you can test the complete upgrade path."
            : "Payments are live. Amounts are in paise (₹1 = 100).",
      };
    }),
  );
}

export async function POST(req: Request) {
  return api(() =>
    withUser(async (user) => {
      const body = (await req.json()) as any;
      const action = String(body.action ?? "subscribe");

      if (action === "cancel") {
        await run("UPDATE subscriptions SET status='cancelled' WHERE user_id=? AND status='active'", user.id);
        await run("UPDATE users SET plan='free' WHERE id=?", user.id);
        return {
          plan: "free",
          message: "Pro is cancelled. Your free features keep working and nothing is deleted.",
        };
      }

      if (action === "restore") {
        const paid = await get<any>(
          "SELECT * FROM subscriptions WHERE user_id=? AND status='active' AND plan LIKE 'pro%' ORDER BY started_at DESC LIMIT 1",
          user.id,
        );
        if (!paid) throw badRequest("No active Pro purchase was found on this account.");
        await run("UPDATE users SET plan='pro' WHERE id=?", user.id);
        return { plan: "pro", message: "Pro restored." };
      }

      if (action !== "subscribe") throw badRequest("Unknown subscription action.");
      const plan = PLANS.find((p) => p.id === String(body.planId ?? ""));
      if (!plan || plan.id === "free") throw badRequest("Pick Pro Monthly or Pro Yearly.");
      const provider = String(body.provider ?? "upi");
      if (!["upi", "card", "netbanking"].includes(provider)) throw badRequest("Choose UPI, card or net banking.");

      // Never accept or store full card/UPI credentials. Only a masked hint is kept.
      let hint: string | null = null;
      if (provider === "upi") {
        const upi = String(body.upiId ?? "").trim();
        if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) throw badRequest("Enter a UPI ID like name@bank.");
        hint = upi.replace(/^(.{2}).*(@.*)$/, "$1***$2");
      } else if (provider === "card") {
        const last4 = String(body.last4 ?? "").replace(/\D/g, "").slice(-4);
        if (last4.length !== 4) throw badRequest("Card payments need a 4-digit reference from the payment page.");
        hint = `**** ${last4}`;
      }

      const days = plan.id === "pro-yearly" ? 365 : 30;
      const id = uid("sub");
      await run(
        "INSERT INTO subscriptions(id, user_id, plan, status, provider, amount, started_at, expires_at) VALUES(?,?,?,?,?,?,?,?)",
        id,
        user.id,
        "pro",
        "active",
        `${provider}:${hint ?? "sandbox"}`,
        plan.price,
        now(),
        `${addDaysDate(today(), days)}T23:59:59.000Z`,
      );
      await run("UPDATE users SET plan='pro' WHERE id=?", user.id);
      await setFlag("payments", (await get<{ value: string }>("SELECT value FROM flags WHERE key='payments'"))?.value ?? "sandbox");

      return {
        plan: "pro",
        invoice: {
          id: `INV-${id.slice(-8).toUpperCase()}`,
          amount: plan.price,
          currency: "INR",
          plan: plan.name,
          periodDays: days,
          provider,
          hint,
          status: "paid",
          sandbox: true,
          paidAt: now(),
        },
        message: `Pro is active for ${days} days. All limits are lifted immediately.`,
        unlocked: plan.features,
      };
    }),
  );
}
