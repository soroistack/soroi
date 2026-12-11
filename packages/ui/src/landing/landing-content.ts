import type { SuiteAppId } from "@soroi/suite";

export type LandingAppId = Exclude<SuiteAppId, "account" | "git">;

export type LandingContent = {
  title: string;
  lead: string;
  // One sentence for search results and link previews.
  description: string;
  mainAlt: string;
  features: [name: string, text: string][];
  detail: { title: string; text: string; alt: string };
  // Only for the apps in desktopApps of @soroi/suite: what their desktop version adds.
  desktop?: string;
};

// The texts of every app's landing page. They say only what the app does today.
export const landingContent: Record<LandingAppId, LandingContent> = {
  notes: {
    title: "Notes that link to each other",
    lead: "Write pages, link them with [[, and find anything from the keyboard. Nothing else in the way.",
    description:
      "Soroi Notes keeps your pages, linked to each other, with search from the keyboard and public links.",
    mainAlt: "A Soroi Notes page with text, a list and links to other pages",
    features: [
      ["Links", "Type [[ and pick a page, or make a new one from what you typed."],
      ["Backlinks", "Every page lists the pages that link to it."],
      ["Images", "Paste an image into the page."],
      ["Saving", "A page saves itself while you write."],
      ["Search", "Press ⌘K to find a page by its title or by its text."],
      ["Sharing", "One click makes a public, read-only link."],
    ],
    detail: {
      title: "All your pages in one list",
      text: "The sidebar and ⌘K hold every page of the workspace, so you get from one page to another without a folder tree.",
      alt: "The list of pages in Soroi Notes",
    },
    desktop:
      "It opens on a page, ready to type, and keeps every page on your computer with no account. Connect it to Soroi to see the same pages here.",
  },
  photos: {
    title: "All your photos, kept as you took them",
    lead: "Upload from your phone and computer, scroll through the years, and share albums with the people you pick.",
    description:
      "Soroi Photos keeps your original photos and videos on one timeline, with albums, a map, memories and search by what is in the picture.",
    mainAlt: "The Soroi Photos timeline with a year of photos",
    features: [
      ["Originals", "Every file stays as it was, RAW and video too. Duplicates upload once."],
      ["Timeline", "All photos by the day they were taken. Jump to any year from the side."],
      ["Albums", "Share an album with your workspace, or with anyone through a link."],
      ["Map", "Photos with a location show where you took them."],
      ["Search", "Find \"beach\" or \"dog\". Your own AI agent labels the photos over MCP."],
      ["Memories", "On this day, one, two or five years ago."],
    ],
    detail: {
      title: "Every place you have been",
      text: "The map shows photos where they were taken. Move it, and the photos next to it follow.",
      alt: "The map view of Soroi Photos",
    },
  },
  split: {
    title: "Shared costs without the maths",
    lead: "Add what you paid, pick who shares it, and see who owes whom. One tap settles up.",
    description:
      "Soroi Split keeps shared expenses for trips, flats and teams: split equally or by amounts, percentages or shares, and settle up with the fewest payments.",
    mainAlt: "A trip group in Soroi Split with expenses and balances",
    features: [
      ["Four ways to split", "Equally, by exact amounts, by percentages or by shares."],
      ["Several payers", "Two people paid one bill? Enter what each of them paid."],
      ["Guests", "Add friends by name. They need no account."],
      ["Settle up", "Split works out the fewest payments that make everyone even."],
      ["Undo", "Deleted an expense by mistake? Bring it back from the message."],
      ["CSV", "Download every expense of a group for a spreadsheet."],
    ],
    detail: {
      title: "Every cent adds up",
      text: "Amounts are split to the cent, and the leftover cent always goes to someone, so the shares add up to the bill.",
      alt: "The expense form of Soroi Split with a split by shares",
    },
  },
  docs: {
    title: "Documents on real pages",
    lead: "Write letters, offers and reports the way they will print. Open a Word file and carry on.",
    description:
      "Soroi Docs writes documents on A4 or Letter pages, opens and saves Word files, and prints to PDF.",
    mainAlt: "A two-page offer in Soroi Docs with a heading, a table and a page break",
    features: [
      ["Pages", "A4 or Letter, with the page breaks that print will use."],
      ["Word files", "Import a .docx, download a .docx. Images come along."],
      ["Formatting", "Fonts, sizes, colours, highlights, alignment and lists."],
      ["Tables", "Insert a table, add rows and columns, merge cells."],
      ["PDF", "Print or save as PDF with the same pages you see."],
      ["Agents", "Your own AI agent reads and writes documents over MCP."],
    ],
    detail: {
      title: "What you see is what prints",
      text: "Docs lays the text out on sheets of paper while you type, so a table never ends up split by surprise.",
      alt: "The second page of a document in Soroi Docs",
    },
    desktop:
      "It opens Word files, saves .docx and PDF, and keeps your documents on your computer with no account. Connect it to Soroi to see the same documents here.",
  },
  files: {
    title: "Your files, shared on your terms",
    lead: "Keep files and folders in one place, open them in the browser, and share a folder with a link or with your team.",
    description:
      "Soroi Files stores files and folders, previews them in the browser, and shares them with a link or with people in your workspace.",
    mainAlt: "A folder in Soroi Files with subfolders, PDFs and images, and the storage used in the sidebar",
    features: [
      ["Upload", "Drop files or whole folders. Large files stream straight to storage."],
      ["Preview", "Images, PDFs, video, audio and text open in the browser."],
      ["Share", "A view or edit link, or a person in your workspace."],
      ["Docs and Sheets", "Your documents and spreadsheets show up as files and open in their app."],
      ["Trash", "Deleted files wait 30 days before they go for good."],
      ["Agents", "Your own AI agent lists, reads, uploads and shares files over MCP."],
    ],
    detail: {
      title: "A link that does one job",
      text: "Share a folder with a view link for a client, or an edit link so they can drop their files in. Turn the link off and it is gone for good.",
      alt: "The share dialog of a folder in Soroi Files",
    },
  },
  pdf: {
    title: "PDFs you can read, mark up and fill in",
    lead: "Open a PDF in the browser, highlight it, fill in its form and save it again. Your agent reads it too.",
    description:
      "Soroi PDF keeps your team's PDFs: read them, change their pages, mark them up and fill in forms in the browser.",
    mainAlt: "A contract in Soroi PDF with page thumbnails on the left and a highlighted paragraph",
    features: [
      ["Read", "Zoom, fit to width, thumbnails, jump to a page, search and copy text."],
      ["Pages", "Rotate, delete and reorder pages, merge PDFs, or split pages out into a new PDF."],
      ["Mark up", "Highlight, draw, add text and leave notes."],
      ["Forms", "Fill in the form fields of a PDF."],
      ["Send to Sign", "Send a PDF to Soroi Sign to collect signatures with Smart-ID or an e-mail code."],
      ["Agents", "Your own AI agent reads the text of each page and changes PDFs over MCP."],
    ],
    detail: {
      title: "Fill in without printing",
      text: "Type into the form fields, mark what matters, and save the PDF as a new file or over the old one.",
      alt: "A PDF form in Soroi PDF with filled-in fields",
    },
    desktop:
      "It opens any PDF on your computer to read, mark up and fill in, with no account. Connect it to Soroi to see the same PDFs here.",
  },
  sign: {
    title: "Signatures without printing",
    lead: "Upload any document, ask people to sign it with Smart-ID or an e-mail code, and send everyone the signed copy.",
    description:
      "Soroi Sign collects signatures on any file: qualified ones with Smart-ID, simple ones with an e-mail code, and sends the signed copy to everyone.",
    mainAlt: "A contract in Soroi Sign with two of three signatures done",
    features: [
      ["Any file", "PDF, Word, a scan or anything else. Send it here from Soroi Docs and PDF too."],
      ["Smart-ID", "A qualified electronic signature from Estonia, Latvia, Lithuania and Belgium, in a .asice file DigiDoc opens."],
      ["E-mail code", "People without Smart-ID sign with a code sent to their e-mail."],
      ["Invites", "Each person gets their own link by e-mail. No account needed to sign."],
      ["Everyone gets a copy", "When the last person signs, send the signed files to all of them at once."],
      ["Agents", "Your own AI agent adds documents and invites people over MCP."],
    ],
    detail: {
      title: "No forwarding of attachments",
      text: "Every party sees who has signed. When everyone has, one click e-mails the .asice and the signature report to all of them.",
      alt: "The signing page of Soroi Sign with a Smart-ID verification code",
    },
  },
  slides: {
    title: "Slides you draw",
    lead: "Sketch your talk on one open canvas. Each frame is a slide, and presenting glides from one to the next.",
    description:
      "Soroi Slides is an Excalidraw canvas where frames are slides. Draw, arrange, present full screen, share a link.",
    mainAlt: "A deck in Soroi Slides: slide thumbnails on the left, a hand-drawn diagram on the canvas",
    features: [
      ["Canvas", "Shapes, arrows, text, freehand and images, like Excalidraw."],
      ["Slides", "Frames on the canvas are the slides. Drag them into order."],
      ["Present", "Full screen, arrow keys, smooth moves between slides."],
      ["Share", "A public link opens the deck as a presentation."],
      ["PDF", "Save every slide as a page of one PDF."],
      ["Agents", "Your own AI agent drafts and edits decks over MCP."],
    ],
    detail: {
      title: "Clean by default",
      text: "No templates gallery, no clip art, no transition menu. White slides, a hand-drawn line and room to think.",
      alt: "A slide presented full screen in Soroi Slides",
    },
  },
  calendar: {
    title: "Calendars you share on your terms",
    lead: "Keep several calendars, pick who sees each one, and put your team's calendars next to yours.",
    description:
      "Soroi Calendar keeps your calendars and events, shares each calendar with the people you pick, and shows dated pages from Soroi Notes.",
    mainAlt: "A week in Soroi Calendar with events from three calendars",
    features: [
      ["Calendars", "Keep work, home and team apart, each in its own colour."],
      ["Sharing", "Per calendar: who sees the events and who may change them."],
      ["Others' calendars", "Add a teammate's calendar to your list. Hide it with one click."],
      ["Notes", "Pages with a date in Soroi Notes show on their day. Move them or tick them off here."],
      ["Holidays", "The public holidays of your country, kept up to date for you."],
      ["Repeats and birthdays", "Every series in one list. A birthday needs a name and a date."],
    ],
    detail: {
      title: "The whole month at a glance",
      text: "The month view shows every active calendar at once, so a busy week stands out before you open it.",
      alt: "The month view of Soroi Calendar",
    },
  },
  sheets: {
    title: "Spreadsheets for the whole team",
    lead: "Tabs, formulas and the keys you already know. Paste from any other spreadsheet.",
    description:
      "Soroi Sheets keeps your workspace's spreadsheets: tabs, formulas, CSV files and copy and paste with other spreadsheet apps.",
    mainAlt: "A budget in Soroi Sheets with sums in the last row",
    features: [
      ["Formulas", "SUM, AVERAGE, IF, ROUND and more. References follow when you copy a cell."],
      ["Tabs", "Several tabs in one file. A formula can read another tab."],
      ["Keyboard", "Arrows, Enter, Tab, F2 and Escape work like in other spreadsheets."],
      ["Copy and paste", "Paste a range from Excel or Google Sheets, or copy one out."],
      ["CSV", "Open a CSV file as a new tab, or save a tab as CSV."],
      ["Together", "Everyone in the workspace sees the same sheets and their changes."],
    ],
    detail: {
      title: "Formulas you can read",
      text: "The formula bar shows what a cell holds. A click on a cell while you type adds its address. Errors say what went wrong, like #DIV/0! or #REF!.",
      alt: "A SUMIF formula in the formula bar of Soroi Sheets, above the costs of a trip",
    },
    desktop:
      "It opens CSV files from your bank or from Excel and keeps your sheets on your computer with no account. Connect it to Soroi to see the same sheets here.",
  },
  time: {
    title: "Track hours, then send the invoice",
    lead: "Start a timer from the web, Chrome or the menu bar. At the end of the month, export the hours per project.",
    description:
      "Soroi Time tracks your team's hours per client and project, and gives the admin an export for invoices, a clean-up list and locked periods.",
    mainAlt: "A week of time entries in Soroi Time with a running timer on top",
    features: [
      ["Timer", "Start and stop with one click, or add an entry by hand."],
      ["Week view", "Your entries by day, with the total for each day and the week."],
      ["Invoice export", "Pick a client and a period. Get the hours per project as CSV or PDF."],
      ["Clean up", "Overlaps, timers that ran all night, entries without a project, in one list."],
      ["Questions", "Ask about an entry or a week. The person fixes it or answers, and both see what changed."],
      ["Locked periods", "Lock a month after the invoice, so the hours do not change later."],
    ],
    detail: {
      title: "Hours that match the invoice",
      text: "The admin asks about an entry, the person fixes it, and the change log shows who changed what.",
      alt: "A question about an entry in Soroi Time, with the answer and the change below it",
    },
    desktop:
      "A small window and a timer in the tray or menu bar, with no account. Connect it to Soroi to use the same timer here.",
  },
  status: {
    title: "Uptime checks and a status page in one place",
    lead: "Soroi Status checks your apps and sites every few minutes. A public status page tells your customers what works and what you are fixing.",
    description:
      "Soroi Status checks your apps and sites on an interval, keeps 90 days of uptime, and shows public status pages with incidents, maintenance and postmortems.",
    mainAlt: "Monitors in Soroi Status with their state and 90 days of uptime",
    features: [
      ["Uptime checks", "HTTP status, response time and an optional text on the page. Down after two failed checks in a row."],
      ["90 days of history", "Uptime per monitor, a bar for each day and a response time chart."],
      ["Status pages", "Pick the monitors, their order and their names. Share the link or embed a badge."],
      ["Incidents", "Post updates as you go: Investigating, Identified, Monitoring, Resolved."],
      ["Maintenance", "Plan a window ahead. Its checks do not count as downtime."],
      ["Postmortems", "Write what happened in Markdown. Your own agent can draft it over MCP."],
    ],
    detail: {
      title: "The answer first, the details below",
      text: "A status page opens with one line: all systems operational, or what is wrong. Open incidents and their updates follow, then each monitor's last 90 days.",
      alt: "A public status page of Soroi Status with an open incident above the monitors",
    },
  },
  meet: {
    title: "Video meetings from a link",
    lead: "Start a meeting and send the link. People in your workspace join with their account, guests with just a name.",
    description:
      "Soroi Meet runs video meetings in the browser: camera, microphone, screen share and a grid of everyone in the call, on a media server you host.",
    mainAlt: "A Soroi Meet call with four people in a grid and the call controls below",
    features: [
      ["One link", "Start a meeting at once, or plan one ahead. The link stays the same."],
      ["Guests", "People without an account join with a name. Nothing to install."],
      ["Camera and microphone", "Check them before you join, and turn them off any time."],
      ["Screen share", "Share a window or a screen. It fills the call for everyone."],
      ["Calendar", "Put a planned meeting in Soroi Calendar. The event has a Join link."],
      ["Your own server", "Video runs on a LiveKit media server you host, not on someone else's cloud."],
    ],
    detail: {
      title: "Ready before you join",
      text: "The first page shows your camera and your name. Turn the camera or microphone off, then join. Guests type a name and they are in.",
      alt: "The join page of Soroi Meet with a camera preview, a name field and the Join button",
    },
  },
  issues: {
    title: "Issues on boards, for small teams",
    lead: "One board, one column per status. Drag a card, or press a key.",
    description:
      "Soroi Issues is a fast issue board for small teams, with teams, labels, priorities and comments.",
    mainAlt: "A Soroi Issues board with a column per status and issue cards",
    features: [
      ["Boards", "Drag issues between the columns."],
      ["Teams", "Each team has its own key, so issues get ids like WEB-12."],
      ["Details", "Status, priority, assignee and labels on every issue."],
      ["Writing", "Descriptions and comments in Markdown."],
      ["Keyboard", "C makes an issue, / searches, Ctrl+Enter saves."],
      ["People", "The people of your Soroi workspace, with no extra invites."],
    ],
    detail: {
      title: "Everything about one issue",
      text: "Open a card to read the description, talk it through in comments, and change its status, priority or assignee.",
      alt: "An open issue with its description, comments and fields",
    },
  },
  translate: {
    title: "Your app's texts, in every language",
    lead: "One sheet with a row per text and a column per language. Every change keeps its reason.",
    description:
      "Soroi Translate keeps an app's texts in one sheet, with history, drafts, a command line tool and MCP.",
    mainAlt: "The Soroi Translate sheet with a row per text and a column per language",
    features: [
      ["Sheet", "Edit texts in place, then save them together with a message."],
      ["History", "Every save is a numbered change set. Every text shows its own past, word by word."],
      ["Drafts", "Prepare texts for a release. They go live when someone publishes them."],
      ["Command line", "translate pull writes your JSON files, and translate check stops CI when a text is missing."],
      ["MCP", "Your AI client reads keys and writes texts as change sets with a reason."],
      ["Out of sync", "When one language changes, the others are marked until someone checks them."],
    ],
    detail: {
      title: "Who changed it, and why",
      text: "A change set shows every text before and after, who saved it, from where, and the message they left.",
      alt: "A change set in Soroi Translate with texts before and after",
    },
  },
  secrets: {
    title: "Shared secrets, with a way back",
    lead: "Keep a team's passwords and keys per project. When someone leaves, one click ends their access and lists what to change.",
    description:
      "Soroi Secrets holds a team's secrets per project, with access per person, one-click revoke and a rotation list.",
    mainAlt: "A project in Soroi Secrets with its logins, keys and env files",
    features: [
      ["Access", "Each person reads or edits only the projects you give them."],
      ["Revoke", "One click ends all access of a person, and the share links they made."],
      ["Rotation", "After a revoke, a list shows the secrets that person could see."],
      ["Kinds", "Logins, API keys, env files and notes."],
      ["Activity", "Every reveal, copy and export is in the log."],
      ["Share links", "Send one secret to someone outside, with a link that ends."],
    ],
    detail: {
      title: "Know what to change",
      text: "The rotation list keeps every secret that someone without access has seen, until its value is new.",
      alt: "The rotation list in Soroi Secrets",
    },
    desktop:
      "It fills a login only when you ask, in the browser, a terminal or any other app. Connect it to Soroi to use the same vaults here.",
  },
  design: {
    title: "Every screen on one board",
    lead: "Your AI agent designs the screens in React and Tailwind and pushes them here. Pan and zoom across all of them, with everyone's cursors.",
    description:
      "Soroi Design is a board for the screens your AI agent designs: React and Tailwind over MCP, side by side like on a Figma board, with live cursors and share links.",
    mainAlt: "Desktop and phone screens of a bakery site side by side on a Soroi Design board",
    features: [
      ["Agent made", "Your agent designs on your machine and pushes the finished board over MCP in one go."],
      ["React and Tailwind", "Screens are React components styled with Tailwind, built from the board's own shared components."],
      ["One board", "Every screen side by side. Pan, zoom and step through them like on a Figma board."],
      ["Live cursors", "See who else has the board open and where they point. Pushes show up live."],
      ["Full size", "Open any screen at its real width. Tabs, menus and buttons work."],
      ["Share", "A view link for anyone, an edit link for friends whose own agent changes the board."],
    ],
    detail: {
      title: "Open a screen at full size",
      text: "Double-click a screen to try it at its real width. The arrow keys step through the board.",
      alt: "The pre-order screen of a bakery site at full size in Soroi Design",
    },
  },
  posts: {
    title: "Social posts and ads, in every size",
    lead: "Design posts on an open canvas in your brand's style. Your AI agent makes designs and copies through MCP, and every size exports in one zip.",
    description:
      "Soroi Posts makes social posts and ads on an open canvas, with brand design languages, MCP for AI agents and export in every size.",
    mainAlt: "The Soroi Posts editor with a post and a snap guide",
    features: [
      ["Open canvas", "Text, boxes and circles anywhere. No fixed templates."],
      ["Snapping", "Elements snap to edges, centres and equal gaps. Click a gap to set it."],
      ["Every size", "Instagram, Facebook and Google Ads sizes from one design. Adjust any size by hand."],
      ["Design languages", "Your brand's colours, fonts, corners, voice and kinds of post in one place."],
      ["MCP", "Your AI agent makes designs and copies. The app holds no AI keys."],
      ["Undo", "Undo outlives the page, and it takes back your agent's changes too."],
    ],
    detail: {
      title: "Every size in one zip",
      text: "The picked design and copy in 10 sizes, as PNG files or one zip, with a tracked link for each channel.",
      alt: "The sizes and export page in Soroi Posts",
    },
  },
  errors: {
    title: "Your app's errors, in one inbox",
    lead: "Errors come in from your apps, turn into issues, and stay until you resolve them.",
    description:
      "Soroi Errors collects errors from your apps, groups them into issues and shows what to fix first.",
    mainAlt: "The Soroi Errors inbox of a project with its issues",
    features: [
      ["Issues", "The same error arrives once, with a count and the last time it happened."],
      ["Details", "Stack trace, request and release of each event."],
      ["JavaScript", "Browsers, Node, Bun and Deno."],
      ["PHP", "PHP 8.1 and up, Laravel and Symfony."],
      ["Python", "Django, Flask and FastAPI."],
      ["HTTP", "Any other language can send one JSON request."],
    ],
    detail: {
      title: "From the error to the line",
      text: "An issue shows the stack trace with your code first, and the request that caused it.",
      alt: "An issue in Soroi Errors with its stack trace",
    },
  },
  analytics: {
    title: "All your sites at a glance",
    lead: "The traffic of every site side by side, so you see what grew and what dropped. No cookies, so no consent banner.",
    description:
      "Soroi Analytics shows the traffic of all your sites on one screen, without cookies or stored IP addresses.",
    mainAlt: "The Soroi Analytics overview with a chart and a row per site",
    features: [
      ["Overview", "Visitors today and this week, the change and a 14-day trend for each site."],
      ["Compare", "Every site on one chart, by visitors or by growth."],
      ["Privacy", "No cookies, no local storage, no fingerprinting. IP addresses are never stored."],
      ["Script", "One tag of less than 2 KB. Page changes in single-page apps count by themselves."],
      ["MCP", "Your AI client adds a site to your app and answers questions about its traffic."],
      ["Simple", "Pageviews, sources and pages. No report builder."],
    ],
    detail: {
      title: "One site, closer",
      text: "Open a site for its pages, its sources and the days behind a jump or a drop.",
      alt: "One site in Soroi Analytics with its pages and sources",
    },
  },
  deploy: {
    title: "Push a repo, and it runs",
    lead: "Deploy apps to your own servers: built from Git, live over HTTPS, with a database and nightly copies. Open to invited workspaces for now.",
    description:
      "Soroi Deploy builds your apps from Git and runs them on your own servers, with databases, domains and backups.",
    mainAlt: "An app in Soroi Deploy with its deploys and their state",
    features: [
      ["Apps", "Every push builds and goes live after a health check. The old version serves until then."],
      ["Servers", "Many small apps share one server, with live CPU, memory and disk."],
      ["Databases", "Each app can have its own Postgres, copied every night and encrypted."],
      ["Domains", "Point a domain at the server and HTTPS comes by itself."],
      ["AI", "Claude plans a change over MCP. You approve what costs money or deletes."],
      ["Security", "Critical vulnerabilities in what you run, and the fixes for them."],
    ],
    detail: {
      title: "Logs, metrics and the way back",
      text: "Read what the app prints as it runs, see what it uses, and roll back to any earlier deploy.",
      alt: "The live logs of an app in Soroi Deploy",
    },
  },
  map: {
    title: "Maps and routes that run on our own servers",
    lead: "Search a place, pick a route and drive. Traffic and road works come from open data.",
    description:
      "Soroi Map shows the map, finds places and addresses, and plans routes by car, bike or on foot, with live traffic and road works in Estonia.",
    mainAlt: "A car route across Tallinn in Soroi Map, with slow streets in orange",
    features: [
      ["Search", "Places, shops and street addresses. Right-click the map to see what is there."],
      ["Routes", "By car, bike or on foot, with turn-by-turn steps and up to three choices."],
      ["Live traffic", "Slow streets from city bus positions and from drivers who share their speed."],
      ["Road works", "Closures, detours and speed limits from the Estonian Transport Administration."],
      ["Speed cameras", "Fixed cameras on the map and a warning before you reach one."],
      ["Phone app", "Voice guidance, the next turn in big letters, and a new route when you miss one."],
    ],
    detail: {
      title: "Traffic you can see before you leave",
      text: "Each route shows its delay from traffic. Closed and slow roads are on the map, so you know why a route goes the long way.",
      alt: "Three route choices in Soroi Map with their times and traffic delays",
    },
  },
  chat: {
    title: "Team chat for the people in your workspace",
    lead: "Channels for topics, direct messages for the rest, and threads so a side question stays out of the way.",
    description:
      "Soroi Chat is team chat for your Soroi workspace: channels, direct messages, threads, mentions and files, live in the browser.",
    mainAlt: "A channel in Soroi Chat with messages, a thread and the list of channels",
    features: [
      ["Channels", "One channel per topic. Anyone in the workspace can find and join it."],
      ["Direct messages", "Write to one person without a channel."],
      ["Threads", "Reply to a message in a thread, so the channel stays readable."],
      ["Mentions", "Type @ and a name. That person sees it in Activity."],
      ["Files", "Drop images and files into a message. Images show in the chat."],
      ["Live", "New messages show at once, in every open tab."],
    ],
    detail: {
      title: "Know what you missed",
      text: "Channels with new messages stand out in the list, and a line marks where you stopped reading.",
      alt: "The channel list of Soroi Chat with unread channels and a mention",
    },
  },
  support: {
    title: "Answer your customers from one inbox",
    lead: "A chat widget for your site and an e-mail address, both in one team inbox. Your agent can read and answer the questions too.",
    description:
      "Soroi Support is a simple customer inbox: a chat widget with one script tag, e-mail in and out, open and closed conversations, assignees and MCP tools for your own agent.",
    mainAlt: "The Soroi Support inbox with open conversations and one customer question",
    features: [
      ["Chat widget", "One script tag on your site or app. Visitors write without an account."],
      ["Replies by e-mail", "A visitor who leaves an address gets your answer by e-mail when the chat is closed."],
      ["E-mail in", "Every inbox has its own address. Forward your support address to it."],
      ["One team inbox", "Open and closed conversations, and who takes each one."],
      ["Live", "New questions and answers show at once, in the inbox and in the widget."],
      ["Your agent", "Your own agent reads the questions and answers them over MCP. The app has no AI of its own."],
    ],
    detail: {
      title: "The whole conversation, wherever it started",
      text: "Chat messages and e-mails land in the same thread. Answer once; Support picks the widget or e-mail.",
      alt: "A conversation in Soroi Support with the customer's messages, a team answer and the assignee",
    },
  },
};
