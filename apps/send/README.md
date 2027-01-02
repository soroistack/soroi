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

| Works                                                                                                                                                                         | Does not                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `POST /emails`, `POST /emails/batch`, `GET /emails/:id`, `POST /emails/:id/cancel`, `GET /emails/receiving/:id`, `GET /emails/receiving/:id/attachments` (base64, for 7 days) | Domains, keys, audiences and broadcasts over the API |
| `html`, `text`, `cc`, `bcc`, `reply_to`, `headers`, `tags`, `Idempotency-Key`                                                                                                 | Templates and `react` without the SDK                |
| `attachments` with `content`, up to 15 MB in all                                                                                                                              | `attachments` with `path`                            |
| `scheduled_at` as an ISO time                                                                                                                                                 | `scheduled_at` as words ("in 1 hour")                |
| Webhooks with `svix-*` or `webhook-*` headers                                                                                                                                 | Opens and clicks                                     |

Not in Resend: `send_once: true` in the body never repeats an e-mail that a restart of Send cut off, and `POST /emails/cancel` with an `Idempotency-Key` header cancels the e-mail sent with that key, also when it has not arrived yet. Soroi Newsletters uses both.

Limits, counted in recipients: a key sends to 200 a minute and 5,000 a day, a workspace to 500 a minute and 20,000 a day. Over the limit the API answers 429 with `retry-after`.

## Amazon SES

Do this once, in one region. These steps follow the AWS docs. Nobody has run them against a real account yet.

1. Ask for production access: https://eu-north-1.console.aws.amazon.com/ses/home?region=eu-north-1#/account, **Request production access**, type Transactional. AWS answers within 4 days. Until then SES sends only to addresses you verified there, 200 a day.
2. Open https://eu-north-1.console.aws.amazon.com/cloudshell/home?region=eu-north-1 and paste:

```sh
export AWS_REGION=eu-north-1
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

### Receive e-mail

Optional. It needs the steps above. Do this once: the rule has no recipients, so it takes e-mail for every domain that is confirmed in Send, and for their subdomains.

1. Paste in the same CloudShell:

```sh
export AWS_REGION=eu-north-1
account=$(aws sts get-caller-identity --query Account --output text)
topic=arn:aws:sns:$AWS_REGION:$account:soroi-send-events
bucket=soroi-send-inbound-$account
rule=arn:aws:ses:$AWS_REGION:$account:receipt-rule-set/soroi-send:receipt-rule/inbound
aws s3api create-bucket --bucket $bucket --create-bucket-configuration LocationConstraint=$AWS_REGION
aws s3api put-bucket-lifecycle-configuration --bucket $bucket --lifecycle-configuration '{"Rules":[{"ID":"week","Status":"Enabled","Filter":{},"Expiration":{"Days":7}}]}'
aws s3api put-bucket-policy --bucket $bucket --policy '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ses.amazonaws.com"},"Action":"s3:PutObject","Resource":"arn:aws:s3:::'$bucket'/*","Condition":{"StringEquals":{"AWS:SourceAccount":"'$account'","AWS:SourceArn":"'$rule'"}}}]}'
aws sns set-topic-attributes --topic-arn $topic --attribute-name Policy --attribute-value '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ses.amazonaws.com"},"Action":"sns:Publish","Resource":"'$topic'","Condition":{"StringEquals":{"AWS:SourceAccount":"'$account'","AWS:SourceArn":["arn:aws:ses:'$AWS_REGION:$account':configuration-set/soroi-send","'$rule'"]}}}]}'
aws iam put-user-policy --user-name soroi-send --policy-name inbound --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:GetObject","Resource":"arn:aws:s3:::'$bucket'/*"}]}'
aws ses create-receipt-rule-set --rule-set-name soroi-send
sleep 10
aws ses create-receipt-rule --rule-set-name soroi-send --rule '{"Name":"inbound","Enabled":true,"ScanEnabled":true,"Actions":[{"S3Action":{"BucketName":"'$bucket'","TopicArn":"'$topic'"}}]}'
aws ses set-active-receipt-rule-set --rule-set-name soroi-send
echo "SES_INBOUND_BUCKET=$bucket"
```

2. Set `SES_INBOUND_BUCKET` and deploy.

After that an app that receives needs nothing in AWS:

1. Set the MX record that the domain's page in Send shows under **Receive e-mail**.
2. Add a webhook in Send with the event **Received**.
3. Make a key with full access, so the app can read the e-mail and its attachments.

## Production

Image: `apps/send/Dockerfile` (context = repo root), release command `node .output/release.cjs`, health `/api/health`. Release Account first: it gives the role `soroi_send` its rights.

| Env                                          | Value                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| `BASE_URL`, `SOROI_DOMAIN`, `AUTH_SECRET`    | As in the other apps                                                            |
| `POSTGRES_URL`                               | Account's database with the role `soroi_send`                                   |
| `SEND_WORKSPACES`                            | Ids of the workspaces that may send, with commas. Empty: nobody. `*`: everybody |
| `SES_REGION`                                 | `eu-north-1`                                                                    |
| `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY` | The access key of the IAM user `soroi-send`                                     |
| `SES_CONFIGURATION_SET`                      | `soroi-send`                                                                    |
| `SES_SNS_TOPIC_ARN`                          | The ARN of the topic                                                            |
| `SES_MAX_PER_SECOND`                         | The send rate of the SES account. 1 in the sandbox                              |

Run one process. The send rate is counted in the process.
