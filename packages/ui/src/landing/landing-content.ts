import type { SuiteAppId } from "@soroi/suite";

export type LandingAppId = Exclude<SuiteAppId, "account">;

export type LandingContent = {
  title: string;
  // One sentence for search results and link previews.
  description: string;
  features: [name: string, text: string][];
  // Only for the apps in desktopApps of @soroi/suite: what their desktop version adds.
  desktop?: string;
};

// The texts of every app's landing page. They say only what the app does today.
export const landingContent: Record<LandingAppId, LandingContent> = {
  notes: {
    title: "Notes that link to each other",
    description:
      "Soroi Notes keeps your pages, linked to each other, with search from the keyboard and public links.",
    features: [
      ["Links", "Type [[ and pick a page, or make a new one from what you typed."],
      ["Backlinks", "Every page lists the pages that link to it."],
      ["Images", "Paste an image into the page."],
      ["Saving", "A page saves itself while you write."],
      ["Search", "Press ⌘K to find a page by its title or by its text."],
      ["Sharing", "One click makes a public, read-only link."],
    ],
    desktop:
      "It opens on a page, ready to type, and keeps every page on your computer with no account. Connect it to Soroi to see the same pages here.",
  },
  photos: {
    title: "Every photo finds its day",
    description:
      "Soroi Photos keeps your original photos and videos on one timeline, with albums, a map, memories and search by what is in the picture.",
    features: [
      ["Originals", "Every file stays as it was, RAW and video too. Duplicates upload once."],
      ["Timeline", "All photos by the day they were taken. Jump to any year from the side."],
      ["Albums", "Share an album with the people you pick, or with anyone through a link."],
      ["Map", "Photos with a location show where you took them."],
      ["Search", "Find \"beach\" or \"dog\". Your own AI agent labels the photos over MCP."],
      ["Memories", "On this day, one, two or five years ago."],
    ],
    desktop:
      "It backs up the photo folders on your computer to your library, RAW and video included. It runs in the tray, sends each file once and never deletes anything.",
  },
  split: {
    title: "Someone pays, all end up even",
    description:
      "Soroi Split keeps shared expenses for trips, flats and teams: split equally or by amounts, percentages or shares, and settle up with the fewest payments.",
    features: [
      ["Four ways to split", "Equally, by exact amounts, by percentages or by shares."],
      ["Several payers", "Two people paid one bill? Enter what each of them paid."],
      ["Guests", "Add friends by name. They need no account."],
      ["Settle up", "Split works out the fewest payments that make everyone even."],
      ["Undo", "Deleted an expense by mistake? Bring it back from the message."],
      ["CSV", "Download every expense of a group for a spreadsheet."],
    ],
  },
  docs: {
    title: "Write offers and contracts",
    description:
      "Soroi Docs writes offers, letters and contracts on A4 or Letter pages, opens and saves Word files, and prints to PDF.",
    features: [
      ["Pages", "A4 or Letter, with the page breaks that print will use."],
      ["Word files", "Import a .docx, download a .docx. Images come along."],
      ["Formatting", "Fonts, sizes, colours, highlights, alignment and lists."],
      ["Tables", "Insert a table, add rows and columns, merge cells."],
      ["PDF", "Print or save as PDF with the same pages you see."],
      ["Agents", "Your own AI agent reads and writes documents over MCP."],
    ],
    desktop:
      "It opens Word files, saves .docx and PDF, and keeps your documents on your computer with no account. Connect it to Soroi to see the same documents here.",
  },
  files: {
    title: "Keep your files in one place",
    description:
      "Soroi Files keeps your files and folders in one place, opens them in any browser and shares a folder with one link.",
    features: [
      ["Upload", "Drop files or whole folders. Large files stream straight to storage."],
      ["Preview", "Images, PDFs, video, audio and text open in the browser."],
      ["Share", "A view or edit link, or a person in your workspace."],
      ["Docs and Sheets", "Your documents and spreadsheets show up as files and open in their app."],
      ["Trash", "Deleted files wait 30 days before they go for good."],
      ["Agents", "Your own AI agent lists, reads, uploads and shares files over MCP."],
    ],
  },
  pdf: {
    title: "PDFs you fill in, not print",
    description:
      "Soroi PDF keeps your team's PDFs: read them, change their pages, mark them up and fill in forms in the browser.",
    features: [
      ["Read", "Zoom, fit to width, thumbnails, jump to a page, search and copy text."],
      ["Pages", "Rotate, delete and reorder pages, merge PDFs, or split pages out into a new PDF."],
      ["Mark up", "Highlight, draw, add text and leave notes."],
      ["Forms", "Fill in the form fields of a PDF."],
      ["Save", "Save over the old file or as a new one, then download or print it."],
      ["Agents", "Your own AI agent reads the text of each page and changes PDFs over MCP."],
    ],
    desktop:
      "It opens any PDF on your computer to read, mark up and fill in, with no account. Connect it to Soroi to see the same PDFs here.",
  },
  calendar: {
    title: "See your whole week at once",
    description:
      "Soroi Calendar shows work, home and trips in one week, each in its own colour, next to the calendars of your family and your team.",
    features: [
      ["Calendars", "Keep work, home and trips apart, each in its own colour."],
      ["Others' calendars", "Add a teammate's calendar to your list. Hide it with one click."],
      ["Repeats and birthdays", "Every series in one list. A birthday needs a name and a date."],
      ["Sharing", "Per calendar: who sees the events and who may change them."],
      ["Notes", "Pages with a date in Soroi Notes show on their day. Move them or tick them off here."],
      ["Holidays", "The public holidays of your country, kept up to date for you."],
    ],
    desktop:
      "On the desktop it is called Dayglass: a month and the day's events, one click away in your menu bar or waybar. It works with no account. Connect it to Soroi to see and add events in the same calendars.",
  },
  sheets: {
    title: "Add it up in a spreadsheet",
    description:
      "Soroi Sheets is a spreadsheet for your workspace: formulas, tabs, and Excel and CSV files in and out.",
    features: [
      ["Formulas", "SUM, AVERAGE, IF, ROUND and more. References follow when you copy a cell."],
      ["Tabs", "Several tabs in one file. A formula can read another tab."],
      ["Keyboard", "Arrows, Enter, Tab, F2 and Escape work like in other spreadsheets."],
      ["Copy and paste", "Paste a range from Excel or Google Sheets, or copy one out."],
      ["CSV", "Open a CSV file as a new tab, or save a tab as CSV."],
      ["Together", "Everyone in the workspace sees the same sheets and their changes."],
    ],
    desktop:
      "It opens CSV files from your bank or from Excel and keeps your sheets on your computer with no account. Connect it to Soroi to see the same sheets here.",
  },
  time: {
    title: "Every hour on the invoice",
    description:
      "Soroi Time tracks your team's hours per client and project, and gives the admin an export for invoices, a clean-up list and locked periods.",
    features: [
      ["Timer", "Start and stop with one click, or add an entry by hand."],
      ["Week view", "Your entries by day, with the total for each day and the week."],
      ["Invoice export", "Pick a client and a period. Get the hours per project as CSV or PDF."],
      ["Clean up", "Overlaps, timers that ran all night, entries without a project, in one list."],
      ["Questions", "Ask about an entry or a week. The person fixes it or answers, and both see what changed."],
      ["Locked periods", "Lock a month after the invoice, so the hours do not change later."],
    ],
    desktop:
      "A small window and a timer in the tray or menu bar, with no account. Connect it to Soroi to use the same timer here.",
  },
  meet: {
    title: "Send a link and talk",
    description:
      "Soroi Meet runs video meetings in the browser: camera, microphone, screen share and a grid of everyone in the call, on a media server you host.",
    features: [
      ["One link", "Start a meeting at once, or plan one ahead. The link stays the same."],
      ["Guests", "People without an account join with a name. Nothing to install."],
      ["Camera and microphone", "Check them before you join, and turn them off any time."],
      ["Screen share", "Share a window or a screen. It fills the call for everyone."],
      ["Calendar", "Put a planned meeting in Soroi Calendar. The event has a Join link."],
      ["Your own server", "Video runs on a LiveKit media server you host, not on someone else's cloud."],
    ],
  },
  issues: {
    title: "Write it down, see it done",
    description:
      "Soroi Issues is a fast issue board for small teams, with teams, labels, priorities and comments.",
    features: [
      ["Boards", "Drag issues between the columns."],
      ["Teams", "Each team has its own key, so issues get ids like WEB-12."],
      ["Details", "Status, priority, assignee and labels on every issue."],
      ["Writing", "Descriptions and comments in Markdown."],
      ["Keyboard", "C makes an issue, / searches, Ctrl+Enter saves."],
      ["People", "The people of your Soroi workspace, with no extra invites."],
    ],
  },
  translate: {
    title: "Translate your app in one sheet",
    description:
      "Soroi Translate keeps the texts of your app in one sheet, a row for each text and a column for each language, and writes them into your code.",
    features: [
      ["Sheet", "Edit texts in place, then save them together with a message."],
      ["Command line", "translate pull writes your JSON files, and translate check stops CI when a text is missing."],
      ["Out of sync", "When one language changes, the others are marked until someone checks them."],
      ["MCP", "Your AI client reads keys and writes texts as change sets with a reason."],
      ["History", "Every save is a numbered change set. Every text shows its own past, word by word."],
      ["Branches", "Prepare texts for a release on a branch, then merge them into main."],
    ],
  },
  secrets: {
    title: "Remember one password",
    description:
      "Soroi Secrets is a password manager for you, your family and your team. Logins, 2FA codes, keys and notes are encrypted before they leave your browser.",
    features: [
      ["Logins", "Press ⌘K, type a name and hit Enter to copy a password."],
      ["2FA codes", "The six-digit code sits next to the login it belongs to."],
      ["New passwords", "Generate writes 24 random characters, so nobody has to think one up."],
      ["Encrypted", "Names, usernames and values are sealed in your browser. We get neither your master password nor your secret key."],
      ["Shared projects", "Each person reads or edits only the projects you give them. One click ends their access."],
      ["Share links", "Send one secret to someone outside, with a link that ends."],
    ],
    desktop:
      "It fills a login only when you ask, in the browser, a terminal or any other app. Connect it to Soroi to use the same vaults here.",
  },
  design: {
    title: "Every screen on one board",
    description:
      "Soroi Design is a board for the screens your AI agent designs: React and Tailwind over MCP, side by side like on a Figma board, with live cursors and share links.",
    features: [
      ["Agent made", "Your agent designs on your machine and pushes the finished board over MCP in one go."],
      ["React and Tailwind", "Screens are React components styled with Tailwind, built from the board's own shared components."],
      ["One board", "Every screen side by side. Pan, zoom and step through them like on a Figma board."],
      ["Live cursors", "See who else has the board open and where they point. Pushes show up live."],
      ["Full size", "Open any screen at its real width. Tabs, menus and buttons work."],
      ["Share", "A view link for anyone, an edit link for friends whose own agent changes the board."],
    ],
  },
  posts: {
    title: "Make posts in your brand's look",
    description:
      "Soroi Posts makes social posts and ads in the look of your brand. Your own AI agent designs them, you pick one, change it and download every size.",
    features: [
      ["Designs", "Your own AI agent makes designs and copies over MCP. You pick one."],
      ["Open canvas", "Text, boxes and circles anywhere. No fixed templates."],
      ["Design languages", "Your brand's colours, fonts, corners, voice and kinds of post in one place."],
      ["Every size", "Instagram, Facebook and Google Ads sizes from one design. Adjust any size by hand."],
      ["Snapping", "Elements snap to edges, centres and equal gaps. Click a gap to set it."],
      ["Undo", "Undo outlives the page, and it takes back your agent's changes too."],
    ],
    desktop:
      "A small window for replies. Your own Claude Code finds threads where your brand can help and drafts an answer. You read it, press Enter to see it on the page in Rove, and Enter again to post it.",
  },
  monitor: {
    title: "See what broke in your code",
    description:
      "Soroi Monitor collects the errors of your apps with the line that caused each one, checks if your sites are up and gives your customers a status page.",
    features: [
      ["Issues", "The same error arrives once, with a count and the last time it happened."],
      ["SDKs", "JavaScript, PHP and Python. Any other language sends one JSON request."],
      ["Uptime checks", "HTTP status, response time and an optional text on the page. Down after two failed checks in a row."],
      ["Status pages", "Pick the monitors, their order and their names. Share the link or embed a badge."],
      ["Incidents", "Post updates as you go: Investigating, Identified, Monitoring, Resolved. Plan maintenance ahead."],
      ["Postmortems", "Write what happened in Markdown. Your own agent can draft it over MCP."],
    ],
  },
  analytics: {
    title: "See which site grew and why",
    description:
      "Soroi Analytics shows the visitors of all your sites on one chart and who sent them, without cookies or stored IP addresses.",
    features: [
      ["Overview", "Visitors today and this week, the change and a 14-day trend for each site."],
      ["Compare", "Every site on one chart, by visitors or by growth."],
      ["Privacy", "No cookies, no local storage, no fingerprinting. IP addresses are never stored."],
      ["Script", "One tag of less than 2 KB. Page changes in single-page apps count by themselves."],
      ["MCP", "Your AI client adds a site to your app and answers questions about its traffic."],
      ["Simple", "Pageviews, sources and pages. No report builder."],
    ],
  },
  deploy: {
    title: "Push your code, it goes live",
    description:
      "Soroi Deploy builds your apps from Git and runs them on servers you buy there, with databases, domains, backups and security fixes.",
    features: [
      ["Apps", "Every push builds and goes live after a health check. The old version serves until then."],
      ["Servers", "Buy one here, or queue a size that is sold out. Many small apps share one server."],
      ["Databases", "Each app can have its own Postgres. A locked copy is made every night and kept for 30 days."],
      ["Domains", "Point a domain at the server and HTTPS comes by itself."],
      ["AI", "Claude plans a change over MCP. You approve what costs money or deletes."],
      ["Security", "Critical vulnerabilities in what you run. Most fixes go on by themselves."],
    ],
  },
  map: {
    title: "The quick way from here",
    description:
      "Soroi Map finds places and addresses and plans routes by car, bike or on foot. In Estonia the routes go around jams and closed roads. No account needed.",
    features: [
      ["Search", "Places, shops and street addresses. Right-click the map to see what is there."],
      ["Routes", "By car, bike or on foot, with turn-by-turn steps and up to three choices."],
      ["Jams", "Tallinn's buses show which streets are slow. The delay is part of the time."],
      ["Closed roads", "Closures and speed limits on national roads from the Estonian Transport Administration."],
      ["Trip times", "Leave at or arrive by a set time."],
      ["Parking", "Public lots near the destination, with the walk from the lot counted in."],
    ],
  },
  chat: {
    title: "One chat for work and home",
    description:
      "Soroi Chat is one chat for work and home: channels and threads for your team, private chats and groups for your family and friends, with one login.",
    features: [
      ["Channels", "One channel per topic. Anyone in the workspace can find and join it."],
      ["Direct messages", "Write to one person without a channel."],
      ["Threads", "Reply to a message in a thread, so the channel stays readable."],
      ["Mentions", "Type @ and a name. That person sees it in Activity."],
      ["Files", "Drop images and files into a message. Images show in the chat."],
      ["Live", "New messages show at once, in every open tab."],
    ],
    desktop:
      "The same channels and direct messages in a window of their own, with a notification for every mention and direct message.",
  },
  ads: {
    title: "Google and Meta ads on one page",
    description:
      "Soroi Ads shows Google and Meta campaigns in one table with the month's budget, and asks before any change your agent makes. For now it runs on demo accounts.",
    features: [
      ["Results first", "Bookings, leads or sales, and what each one costs, against the period before."],
      ["Month budget", "One budget per platform, with the spend of every day so far."],
      ["Boosts", "Boost a Facebook or Instagram post for a few days. It stops by itself."],
      ["Calendar", "When each campaign ran, when posts went out and when something changed."],
      ["Ads from Posts", "Pick a Soroi Posts post and a copy, and it becomes an ad."],
      ["Approvals", "Your agent proposes changes over MCP. Nothing that spends money runs without your yes."],
    ],
  },
  support: {
    title: "Answer customers from one inbox",
    description:
      "Soroi Support puts the questions from the chat on your site and from e-mail in one inbox, where your team answers them.",
    features: [
      ["One team inbox", "Questions from the chat and from e-mail in one list, and who takes each one."],
      ["Chat widget", "One script tag on your site or app. Visitors write without an account."],
      ["E-mail in", "Every inbox has its own address. Forward your support address to it."],
      ["Live", "New questions and answers show at once, in the inbox and in the widget."],
      ["Replies by e-mail", "A visitor who leaves an address gets your answer by e-mail when the chat is closed."],
      ["Your agent", "Your own agent reads the questions and answers them over MCP. The app has no AI of its own."],
    ],
  },
  apis: {
    title: "API docs that keep up with your code",
    description:
      "Soroi APIs keeps the docs of your APIs current: endpoints, example answers, curl and guides, for your team, on a public page with only what you pick, or on your own site.",
    features: [
      ["From your code", "Your own agent reads the routes and saves what changed over MCP. The app has no AI of its own."],
      ["Every endpoint", "Parameters, body fields, example answers and a curl command to copy."],
      ["Guides", "Flows show which calls to make, in what order, and what to keep from each answer."],
      ["Public page", "Off until you publish. You pick the endpoints, guides and servers it shows."],
      ["Your own site", "A package for Laravel, Node and Python apps adds the docs page to your own app."],
      ["Private parts", "Source links, test cases and internal steps are for the team. They never reach the public page."],
      ["OpenAPI", "Start from an OpenAPI 3 file in JSON."],
    ],
  },
  git: {
    title: "Push, review and merge",
    description:
      "Soroi Git hosts your code. Push over SSH or HTTPS, read the changes together, see if the tests pass, and merge.",
    features: [
      ["Push and pull", "Over SSH with your keys, or over HTTPS with an access token."],
      ["Merge requests", "Comment on lines, approve, see conflicts early, and merge with one click."],
      ["Pipelines", "Your tests run on every push, on your own runner. Or start the CI you already have with a webhook."],
      ["One key", "⌘K finds a repository, a file, a branch or a line of code."],
      ["Import and mirror", "Copy a repository from GitHub once, or keep it in sync."],
    ],
  },
  mail: {
    title: "All your Gmail in one list",
    description:
      "Soroi Mail shows the mail of all your Gmail addresses in one list. Read, sort and answer with the keyboard. Your answers still leave from Gmail.",
    features: [
      ["All by keyboard", "Read, sort, answer and send with keys. Archive one mail and the next one opens."],
      ["All your addresses", "See the mail of all your Gmail addresses in one list, or one address at a time. A number key opens each."],
      ["Old mail too", "Upload the .mbox file from Google Takeout. Messages you already have are left out."],
      ["Safe HTML", "Mails are cleaned and shown in a closed frame. Images from the web stay blocked until you ask."],
      ["Private", "Only you see your mail. The text is encrypted at rest."],
      ["Your agent", "Your own agent can sort, search and draft over MCP. Only you press Send."],
    ],
  },
  campaigns: {
    title: "Ask for a newsletter and send it",
    description:
      "Soroi Campaigns sends your newsletter. Your own agent designs the mail, you change the words and send it.",
    features: [
      ["Your agent designs it", "Say what the mail is about. Your agent writes and designs it over MCP."],
      ["You change the words", "Click a text in the mail and type."],
      ["Only people who agreed", "Every contact keeps when and where they said yes."],
      ["Leaving takes one click", "Every mail has an unsubscribe link, and it works at once."],
      ["Results", "See who got it, whose address bounced and who left."],
    ],
  },
  send: {
    title: "Send e-mail from your code",
    description:
      "Soroi Send sends e-mail from your code and your own domain, with the Soroi SDK or plain HTTP. It logs every e-mail and tells your app what happened to it.",
    features: [
      ["One call", "Use the Soroi SDK, or send one HTTP request from any language."],
      ["Your domain", "Set the DNS records it shows you. Send checks them and tells you which one is missing."],
      ["Every e-mail", "Sent, delivered, bounced or marked as spam, with the answer of the receiving server."],
      ["Suppression", "An address that bounced or reported spam gets no more e-mail."],
      ["Webhooks", "Your app hears what happened to its e-mails. Every message is signed."],
      ["Your agent", "Your own agent reads the log and checks domains over MCP. The app has no AI of its own."],
    ],
  },
};
