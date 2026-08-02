# FDE Engine Vendor Coverage List

This list catalogs useful vendor object models for the FDE engine. The linked API
documentation is domain research only: the MVP does not implement direct vendor
clients or authentication. Every real connection and tool call runs through a
Composio-managed session.

## Best Starting Vendors

| Priority | Vendor | API docs | Frontend / extension surface | Why it is useful for an FDE engine |
| --- | --- | --- | --- | --- |
| 1 | HubSpot | [HubSpot CRM APIs](https://developers.hubspot.com/docs/api/crm/understanding-the-crm) | [HubSpot app cards / UI extensions](https://developers.hubspot.com/docs/apps/developer-platform/add-features/ui-extensions/extension-points/app-cards/create-an-app-card) | Best first wedge. Clear CRM primitives: contacts, companies, deals, tickets, tasks, emails, calls, meetings, pipelines, custom objects, properties, associations. |
| 2 | Zendesk | [Zendesk API reference](https://developer.zendesk.com/api-reference/) | [Zendesk Apps Framework](https://developer.zendesk.com/documentation/apps/getting-started/overview/) | Great for support workflows. Tickets, users, organizations, macros, comments, sidebars, refund/triage/QA consoles. |
| 3 | Shopify | [Shopify Admin API](https://shopify.dev/docs/api/admin) | [Shopify app extensions](https://shopify.dev/docs/apps/build/app-extensions) | Strong commerce/ops use case. Orders, products, customers, inventory, fulfillment, payments, returns, webhooks. |
| 4 | Jira / Atlassian | [Jira Cloud REST API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/) | [Jira UI modifications](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-ui-modifications--apps-/) | Good for custom engineering/product workflows. Issues, projects, workflows, fields, JQL, dashboards, webhooks. |
| 5 | Google Workspace / Gmail | [Gmail API](https://developers.google.com/workspace/gmail/api/reference/rest) | [Google Workspace add-ons](https://developers.google.com/workspace/add-ons) | Matches the YC email example. Messages, threads, drafts, labels, attachments, history/watch events. Harder because of privacy/OAuth review. |
| 6 | Slack | [Slack APIs](https://docs.slack.dev/apis/) | [Slack surfaces / Block Kit](https://docs.slack.dev/block-kit/) | Useful for work hubs. Channels, messages, users, events, workflows, app surfaces, approvals, triage. |
| 7 | Notion | [Notion API](https://developers.notion.com/reference/intro) | [Notion integrations](https://developers.notion.com/docs) | Good for knowledge/workspace customization. Pages, databases, blocks, comments, search, webhooks. |
| 8 | Airtable | [Airtable Web API](https://airtable.com/developers/web/api/introduction) | [Airtable extensions](https://support.airtable.com/docs/extensions-overview) | Simple structured data source. Bases, tables, records, fields, views. Good for quick FDE prototypes. |
| 9 | GitHub | [GitHub REST API](https://docs.github.com/en/rest) | [GitHub Apps](https://docs.github.com/en/apps) | Developer workflow interfaces. Repos, issues, PRs, projects, actions, code scanning, webhooks. |
| 10 | Linear | [Linear GraphQL API](https://linear.app/developers/graphql) | [Linear OAuth / webhooks](https://linear.app/developers) | Clean modern issue-tracking API. Good for engineering/product workflow UIs. |

## Strong Next Candidates

| Vendor | API docs | Frontend / extension surface | Best FDE use case |
| --- | --- | --- | --- |
| Salesforce | [Salesforce APIs](https://developer.salesforce.com/docs/apis) | [Lightning Platform](https://developer.salesforce.com/developer-centers/lightning-platform) | Enterprise CRM, sales ops, service ops. Powerful but heavier than HubSpot. |
| Microsoft Graph | [Microsoft Graph API](https://learn.microsoft.com/en-us/graph/api/overview) | [Microsoft 365 apps platform](https://learn.microsoft.com/en-us/microsoft-365/apps/) | Outlook, Teams, SharePoint, OneDrive, Calendar, users. Big surface, high enterprise value. |
| ServiceNow | [ServiceNow APIs](https://developer.servicenow.com/dev.do#!/reference/api) | [ServiceNow UI Builder](https://developer.servicenow.com/dev.do#!/learn/learning-plans) | ITSM, enterprise service workflows, approvals, incidents, change requests. |
| Intercom | [Intercom REST API](https://developers.intercom.com/docs/references/rest-api/api.intercom.io) | [Intercom Messenger / apps](https://developers.intercom.com/docs) | Customer support, customer success, inbox workflows. |
| Freshdesk / Freshworks | [Freshdesk API](https://developers.freshdesk.com/api/) | [Freshworks Developer Platform](https://developers.freshworks.com/) | Support workflows, ticket triage, customer service dashboards. |
| Pipedrive | [Pipedrive API](https://developers.pipedrive.com/docs/api/v1) | [Pipedrive Marketplace apps](https://developers.pipedrive.com/) | Sales pipeline and lightweight CRM customization. |
| Zoho CRM | [Zoho CRM API](https://www.zoho.com/crm/developer/docs/api/v8/) | [Zoho extensions](https://www.zoho.com/developer/) | CRM workflows for SMBs and mid-market teams. |
| Asana | [Asana API](https://developers.asana.com/docs) | [Asana app components](https://developers.asana.com/docs/app-components) | Project management and team workflow interfaces. |
| monday.com | [monday.com API](https://developer.monday.com/api-reference/docs) | [monday apps framework](https://developer.monday.com/apps/docs) | Custom ops/project boards and internal workflow tools. |
| ClickUp | [ClickUp API](https://developer.clickup.com/reference) | [ClickUp apps](https://developer.clickup.com/) | Project/task workflows, custom dashboards, team execution views. |

## Specialized API Vendors

| Vendor | API docs | Best FDE use case |
| --- | --- | --- |
| Stripe | [Stripe API](https://docs.stripe.com/api) | Payment operations, refunds, subscriptions, revenue dashboards. |
| QuickBooks Online | [QuickBooks Online API](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/account) | Accounting, invoices, customers, payments, reconciliation workflows. |
| Xero | [Xero Accounting API](https://developer.xero.com/documentation/api/accounting/overview) | Accounting and finance workflow UIs. |
| Twilio | [Twilio API](https://www.twilio.com/docs/usage/api) | Messaging, calling, support/ops communication workflows. |
| Calendly | [Calendly API](https://developer.calendly.com/api-docs) | Scheduling, routing, meeting workflows. |
| Typeform | [Typeform API](https://developer.typeform.com/) | Form response triage, survey workflows, intake dashboards. |
| Mailchimp | [Mailchimp Marketing API](https://mailchimp.com/developer/marketing/api/) | Marketing campaigns, contacts, audience segmentation. |
| GitLab | [GitLab REST API](https://docs.gitlab.com/api/rest/) | DevOps workflows, issues, merge requests, CI/CD, deployments. |
| Figma | [Figma API](https://www.figma.com/developers/api) | Design asset/workflow interfaces, design review dashboards. |
| Dropbox | [Dropbox API](https://www.dropbox.com/developers/documentation/http/documentation) | File/document workflows. |
| Box | [Box API](https://developer.box.com/reference/) | Enterprise content workflows and document operations. |
| Okta | [Okta APIs](https://developer.okta.com/docs/api/) | Identity/admin/security workflows. |
| Trello | [Trello REST API](https://developer.atlassian.com/cloud/trello/rest/) | Lightweight board/workflow interfaces. |
| Webflow | [Webflow Data API](https://developers.webflow.com/data/reference/rest-introduction) | CMS/site management workflows. |

## Recommended Build Order

1. Start with HubSpot.
2. Build a read-only custom dashboard first.
3. Add safe write actions: create task, add note, update deal stage.
4. Add an AI planner that converts a user request into a UI spec.
5. Add Zendesk or Shopify as the second connector.

## MVP Vendor Choice

Use HubSpot first because it has the cleanest mix of:

- public APIs
- test accounts
- clear CRM objects
- real business pain
- predictable workflows
- optional frontend extension through app cards
- enough complexity to prove the FDE engine is real

