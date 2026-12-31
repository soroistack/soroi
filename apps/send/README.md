# Soroi Send

E-mail for your apps, through Amazon SES: own domains, API keys, a log of every e-mail, a suppression list, signed webhooks and MCP tools. Apps send with `@soroi/sdk` or plain HTTP. Runs at send.soroi.dev.

## Local

```sh
cp .env.example .env   # set AUTH_SECRET to the suite's local secret
pnpm install
pnpm db:migrate
SEED_WORKSPACE="My workspace" pnpm seed
pnpm dev               # http://send.soroi.localhost:3255
```

Nothing goes to AWS. E-mail goes to the mail catcher at `SMTP_URL` (Mailroom or Mailpit), and made-up SES events follow after a moment. The recipient picks the event: `bounce@`, `soft-bounce@`, `complaint@` or `delay@` at any domain. Everybody else gets a delivery. Domains under `.test` confirm on the first check, all others stay pending.

Tests need a database `soroi_send_test`: `createdb soroi_send_test && pnpm db:migrate:test && pnpm test`.

## Send from an app

```ts
import { createEmail } from "@soroi/sdk/email";

const email = createEmail({
  key: process.env.SOROI_SEND_KEY, // snd_...
  from: "Acme <orders@acme.com>",
});
await email.send({ to: "ann@example.com", subject: "Your order", html });
```

The SDK needs a version after 0.2.0. Self-hosted: add `url: "https://send.example.com"`.

## Move an app from Resend

The API takes the same requests as Resend, so an app can move before its code does. With the `resend` package it needs two settings:

```sh
RESEND_BASE_URL=https://send.soroi.dev/api
RESEND_API_KEY=snd_...
```

An app that calls `https://api.resend.com/emails` itself changes that URL to `https://send.soroi.dev/api/emails`.

| Works                                                                              | Does not                                             |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `POST /emails`, `POST /emails/batch`, `GET /emails/:id`, `POST /emails/:id/cancel` | Domains, keys, audiences and broadcasts over the API |
| `html`, `text`, `cc`, `bcc`, `reply_to`, `headers`, `tags`, `Idempotency-Key`      | Templates and `react` without the SDK                |
| `attachments` with `content`, up to 15 MB in all                                   | `attachments` with `path`                            |
| `scheduled_at` as an ISO time                                                      | `scheduled_at` as words ("in 1 hour")                |
| Webhooks with `svix-*` or `webhook-*` headers                                      | Opens, clicks and received e-mail                    |

Limits, counted in recipients: a key sends to 200 a minute and 5,000 a day, a workspace to 500 a minute and 20,000 a day. Over the limit the API answers 429 with `retry-after`.

## Amazon SES

Do this once, in one region. These steps follow the AWS docs. Nobody has run them against a real account yet.

1. Ask for production access: https://eu-central-1.console.aws.amazon.com/ses/home?region=eu-central-1#/account, **Request production access**, type Transactional. AWS answers within 4 days. Until then SES sends only to addresses you verified there, 200 a day.
2. Open https://eu-central-1.console.aws.amazon.com/cloudshell/home?region=eu-central-1 and paste:

```sh
export AWS_REGION=eu-central-1
account=$(aws sts get-caller-identity --query Account --output text)
topic=$(aws sns create-topic --name soroi-send-events --query TopicArn --output text)
aws sns set-topic-attributes --topic-arn "$topic" --attribute-name SignatureVersion --attribute-value 2
aws sns set-topic-attributes --topic-arn "$topic" --attribute-name Policy --attribute-value '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ses.amazonaws.com"},"Action":"sns:Publish","Resource":"'"$topic"'","Condition":{"StringEquals":{"AWS:SourceAccount":"'"$account"'","AWS:SourceArn":"arn:aws:ses:'"$AWS_REGION:$account"':configuration-set/soroi-send"}}}]}'
aws sesv2 create-configuration-set --configuration-set-name soroi-send
aws sesv2 create-configuration-set-event-destination --configuration-set-name soroi-send --event-destination-name soroi-send-events \
  --event-destination '{"Enabled":true,"MatchingEventTypes":["DELIVERY","BOUNCE","COMPLAINT","DELIVERY_DELAY","REJECT"],"SnsDestination":{"TopicArn":"'"$topic"'"}}'
aws sesv2 put-account-suppression-attributes --suppressed-reasons BOUNCE COMPLAINT
aws iam create-user --user-name soroi-send
aws iam put-user-policy --user-name soroi-send --policy-name ses --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["ses:SendEmail","ses:SendRawEmail","ses:CreateEmailIdentity","ses:GetEmailIdentity","ses:DeleteEmailIdentity","ses:PutEmailIdentityMailFromAttributes"],"Resource":"*"}]}'
aws iam create-access-key --user-name soroi-send
echo "SES_SNS_TOPIC_ARN=$topic"
```

3. Set the env below from what it printed, and deploy.
4. When `https://send.soroi.dev/api/health` answers, connect the events. In the same CloudShell:

```sh
aws sns subscribe --topic-arn "$(aws sns create-topic --name soroi-send-events --query TopicArn --output text)" --protocol https --notification-endpoint https://send.soroi.dev/api/ses/events
```

Send confirms the subscription itself. Leave raw message delivery off: raw messages have no signature, so Send refuses them.

5. Add a domain in Send, set its DNS records, press **Send me a test**. Then send to `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com` and see both states in the log.

## Production

Image: `apps/send/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Release Account first: it gives the role `soroi_send` its rights.

| Env                                          | Value                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `BASE_URL`, `SOROI_DOMAIN`, `AUTH_SECRET`    | As in the other apps                                                            |
| `POSTGRES_URL`                               | Account's database with the role `soroi_send`                                   |
| `SEND_WORKSPACES`                            | Ids of the workspaces that may send, with commas. Empty: nobody. `*`: everybody |
| `SES_REGION`                                 | `eu-central-1`                                                                  |
| `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY` | The access key of the IAM user `soroi-send`                                     |
| `SES_CONFIGURATION_SET`                      | `soroi-send`                                                                    |
| `SES_SNS_TOPIC_ARN`                          | The ARN of the topic                                                            |
| `SES_MAX_PER_SECOND`                         | The send rate of the SES account. 1 in the sandbox                              |

Run one process. The send rate is counted in the process.
