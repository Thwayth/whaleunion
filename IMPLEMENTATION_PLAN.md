# WhaleUnion Referral System — Implementation Plan

## Audit Summary

**Existing stack:**
- Backend: Python 3.12, FastAPI, asyncpg, Postgres
- Frontend: React + Vite Telegram Mini App
- Auth: Telegram initData signature verification (`wu_api/auth.py`)
- Wallet: `wallet.deposits` / `wallet.withdrawals` with decimal ledger (schema `wallet`)
- Users: Telegram ID as primary key
- No existing KYC module
- No existing referral system

**Reusable:**
- Telegram auth (`telegram_id` dependency)
- Wallet deposit verification (`deposit_watch.py`, `claim_tx`)
- Decimal money handling (numeric(38,6))
- Admin panel pattern (`AdminScreen.jsx`)
- Idempotency patterns from wallet

**Missing integrations (adapters required):**
- KYC provider (no vendor connected; create `KycProvider` interface)
- Anti-fraud scoring service (basic rules only for now)
- Push notifications beyond Telegram bot messages

## Modules to implement

1. **Referral Attribution** — unique codes, server-side binding on registration
2. **Qualification** — KYC adapter + first qualifying deposit check
3. **Rewards Ledger** — immutable entries, 20 USDT per qualified referral, 500 USDT lifetime cap
4. **Anti-Fraud** — self-referral block, duplicate device/IP signals, manual review queue
5. **Ambassador** — application flow after cap reached
6. **Admin** — review queue, manual qualify/reject, config
7. **Frontend** — Referral screen in Mini App

## Configuration (env / DB)

- `REFERRAL_REWARD_USDT` = 20
- `REFERRAL_LIFETIME_CAP_USDT` = 500
- `REFERRAL_MIN_DEPOSIT_USDT` = configurable (default 10)
- `REFERRAL_ENABLED` = false until business params approved
- Attribution window: 30 days (configurable)

## Safety

- All money moves through `referral.ledger` (append-only)
- Idempotency keys on every credit
- Advisory locks per user
- No client-side balance trust
- Real credits disabled until `REFERRAL_ENABLED=true`

## Next steps

1. Migration `005_referral.sql`
2. Service `services/referral.py`
3. Routes in `deposit_routes.py` or new `referral_routes.py`
4. Frontend `ReferralScreen.jsx`
5. Bot handler for `/ref` and start param
