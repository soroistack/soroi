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
    title: "Every photo finds its day",
    lead: "Upload from your phone and your computer, in any order. Photos puts each one on the day you took it.",
    description:
      "Soroi Photos keeps your original photos and videos on one timeline, with albums, a map, memories and search by what is in the picture.",
    mainAlt: "The Soroi Photos timeline in July 2025, with the photos of every day side by side",
    features: [
      ["Originals", "Every file stays as it was, RAW and video too. Duplicates upload once."],
      ["Timeline", "All photos by the day they were taken. Jump to any year from the side."],
      ["Albums", "Share an album with the people you pick, or with anyone through a link."],
      ["Map", "Photos with a location show where you took them."],
      ["Search", "Find \"beach\" or \"dog\". Your own AI agent labels the photos over MCP."],
      ["Memories", "On this day, one, two or five years ago."],
    ],
    detail: {
      title: "Every place you have been",
      text: "The map shows photos where they were taken. Move it, and the photos next to it follow.",
      alt: "The map view of Soroi Photos",
    },
    desktop:
      "It backs up the photo folders on your computer to your library, RAW and video included. It runs in the tray, sends each file once and never deletes anything.",
  },
  split: {
    title: "Someone pays, all end up even",
    lead: "Put in every bill and who shares it. Split adds them all up and finds the fewest payments back.",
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
    title: "Write offers and contracts",
    lead: "Type on real A4 pages, in the browser. Open the Word files people send you, and send back Word or PDF.",
    description:
      "Soroi Docs writes offers, letters and contracts on A4 or Letter pages, opens and saves Word files, and prints to PDF.",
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
    title: "Keep your files in one place",
    lead: "Put files and whole folders here and open them in any browser. When someone else needs a folder, send a link.",
    description:
      "Soroi Files keeps your files and folders in one place, opens them in any browser and shares a folder with one link.",
    mainAlt: "My files in Soroi Files with folders, PDFs and a video, and the storage in use",
    features: [
      ["Upload", "Drop files or whole folders. Large files stream straight to storage."],
      ["Preview", "Images, PDFs, video, audio and text open in the browser."],
      ["Share", "A view or edit link, or a person in your workspace."],
      ["Docs and Sheets", "Your documents and spreadsheets show up as files and open in their app."],
      ["Trash", "Deleted files wait 30 days before they go for good."],
      ["Agents", "Your own AI agent lists, reads, uploads and shares files over MCP."],
    ],
    detail: {
      title: "Share one folder with a link",
      text: "Give a client a link that opens the folder, or one that lets them add their own files too. Turn the link off and it stops working.",
      alt: "The share dialog of a folder in Soroi Files",
    },
  },
  pdf: {
    title: "PDFs you fill in, not print",
    lead: "Type, highlight and draw on the page, then save it. All in the browser.",
    description:
      "Soroi PDF keeps your team's PDFs: read them, change their pages, mark them up and fill in forms in the browser.",
    mainAlt: "A contract in Soroi PDF with page thumbnails on the left and a highlighted paragraph",
    features: [
      ["Read", "Zoom, fit to width, thumbnails, jump to a page, search and copy text."],
      ["Pages", "Rotate, delete and reorder pages, merge PDFs, or split pages out into a new PDF."],
      ["Mark up", "Highlight, draw, add text and leave notes."],
      ["Forms", "Fill in the form fields of a PDF."],
      ["Save", "Save over the old file or as a new one, then download or print it."],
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
  calendar: {
    title: "See your whole week at once",
    lead: "Work, home and trips in one calendar, each in its own colour. Add your family's and your team's calendars next to yours.",
    description:
      "Soroi Calendar shows work, home and trips in one week, each in its own colour, next to the calendars of your family and your team.",
    mainAlt: "A week in Soroi Calendar with events from three calendars",
    features: [
      ["Calendars", "Keep work, home and trips apart, each in its own colour."],
      ["Others' calendars", "Add a teammate's calendar to your list. Hide it with one click."],
      ["Repeats and birthdays", "Every series in one list. A birthday needs a name and a date."],
      ["Sharing", "Per calendar: who sees the events and who may change them."],
      ["Notes", "Pages with a date in Soroi Notes show on their day. Move them or tick them off here."],
      ["Holidays", "The public holidays of your country, kept up to date for you."],
    ],
    detail: {
      title: "The whole month at a glance",
      text: "The month view shows every active calendar at once, so a busy week stands out before you open it.",
      alt: "The month view of Soroi Calendar",
    },
    desktop:
      "On the desktop it is called Dayglass: a month and the day's events, one click away in your menu bar or waybar. It works with no account. Connect it to Soroi to see and add events in the same calendars.",
  },
  sheets: {
    title: "Add it up in a spreadsheet",
    lead: "Type your numbers, write a formula and get the total. Open your Excel files here, and work on the same sheet with your team.",
    description:
      "Soroi Sheets is a spreadsheet for your workspace: formulas, tabs, and Excel and CSV files in and out.",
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
    title: "Every hour on the invoice",
    lead: "Press Start when you start working. At the end of the month, the client's hours come out as a PDF.",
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
  meet: {
    title: "Send a link and talk",
    lead: "Video meetings in the browser. Open the link, say who you are and you are in.",
    description:
      "Soroi Meet runs video meetings in the browser: camera, microphone, screen share and a grid of everyone in the call, on a media server you host.",
    mainAlt: "The list of meetings in Soroi Meet: planned ones first, then the ones used before",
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
    title: "Write it down, see it done",
    lead: "An issue board for small teams. Press C, write one line, and move the card until the work is finished.",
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
    title: "Translate your app in one sheet",
    lead: "Every text of your app is a row, every language a column. Fill in what is missing, then pull the texts into your code.",
    description:
      "Soroi Translate keeps the texts of your app in one sheet, a row for each text and a column for each language, and writes them into your code.",
    mainAlt: "The Soroi Translate sheet with a row per text and a column per language",
    features: [
      ["Sheet", "Edit texts in place, then save them together with a message."],
      ["Command line", "translate pull writes your JSON files, and translate check stops CI when a text is missing."],
      ["Out of sync", "When one language changes, the others are marked until someone checks them."],
      ["MCP", "Your AI client reads keys and writes texts as change sets with a reason."],
      ["History", "Every save is a numbered change set. Every text shows its own past, word by word."],
      ["Branches", "Prepare texts for a release on a branch, then merge them into main."],
    ],
    detail: {
      title: "Who changed it, and why",
      text: "A change set shows every text before and after, who saved it, from where, and the message they left.",
      alt: "A change set in Soroi Translate with texts before and after",
    },
  },
  secrets: {
    title: "Remember one password",
    lead: "A password manager for you, your family and your team. It keeps the rest, and encrypts it before it leaves your browser.",
    description:
      "Soroi Secrets is a password manager for you, your family and your team. Logins, 2FA codes, keys and notes are encrypted before they leave your browser.",
    mainAlt: "The personal vault in Soroi Secrets with logins, notes and 2FA codes",
    features: [
      ["Logins", "Press ⌘K, type a name and hit Enter to copy a password."],
      ["2FA codes", "The six-digit code sits next to the login it belongs to."],
      ["New passwords", "Generate writes 24 random characters, so nobody has to think one up."],
      ["Encrypted", "Names, usernames and values are sealed in your browser. We get neither your master password nor your secret key."],
      ["Shared projects", "Each person reads or edits only the projects you give them. One click ends their access."],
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
    lead: "Your own agent designs them and pushes them here. You look at them side by side, together.",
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
    title: "Make posts in your brand's look",
    lead: "Ask your own AI agent for a few designs, pick one and change it by hand. Then download it in every size for Instagram, Facebook and Google Ads.",
    description:
      "Soroi Posts makes social posts and ads in the look of your brand. Your own AI agent designs them, you pick one, change it and download every size.",
    mainAlt: "The posts of a bakery in Soroi Posts, each with its picked design",
    features: [
      ["Designs", "Your own AI agent makes designs and copies over MCP. You pick one."],
      ["Open canvas", "Text, boxes and circles anywhere. No fixed templates."],
      ["Design languages", "Your brand's colours, fonts, corners, voice and kinds of post in one place."],
      ["Every size", "Instagram, Facebook and Google Ads sizes from one design. Adjust any size by hand."],
      ["Snapping", "Elements snap to edges, centres and equal gaps. Click a gap to set it."],
      ["Undo", "Undo outlives the page, and it takes back your agent's changes too."],
    ],
    detail: {
      title: "Every size in one zip",
      text: "The picked design and copy in 10 sizes, as PNG files or one zip, with a tracked link for each channel.",
      alt: "The sizes and export page in Soroi Posts",
    },
    desktop:
      "A small window for replies. Your own Claude Code finds threads where your brand can help and drafts an answer. You read it, press Enter to see it on the page in Rove, and Enter again to post it.",
  },
  monitor: {
    title: "See what broke in your code",
    lead: "Soroi Monitor collects the errors of all your apps and shows the line that caused each one. It also checks if your sites are up and gives your customers a status page.",
    description:
      "Soroi Monitor collects the errors of your apps with the line that caused each one, checks if your sites are up and gives your customers a status page.",
    mainAlt: "The Soroi Monitor inbox of a project with its issues",
    features: [
      ["Issues", "The same error arrives once, with a count and the last time it happened."],
      ["SDKs", "JavaScript, PHP and Python. Any other language sends one JSON request."],
      ["Uptime checks", "HTTP status, response time and an optional text on the page. Down after two failed checks in a row."],
      ["Status pages", "Pick the monitors, their order and their names. Share the link or embed a badge."],
      ["Incidents", "Post updates as you go: Investigating, Identified, Monitoring, Resolved. Plan maintenance ahead."],
      ["Postmortems", "Write what happened in Markdown. Your own agent can draft it over MCP."],
    ],
    detail: {
      title: "From the error to the line",
      text: "An issue shows the stack trace with your code first, and the request that caused it.",
      alt: "An issue in Soroi Monitor with its stack trace",
    },
  },
  analytics: {
    title: "See which site grew and why",
    lead: "The visitors of all your sites on one chart. When a line jumps, open the site and see who sent them. No cookies, so no consent banner.",
    description:
      "Soroi Analytics shows the visitors of all your sites on one chart and who sent them, without cookies or stored IP addresses.",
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
    title: "Push your code, it goes live",
    lead: "Buy a server here and connect a Git repo. Every push builds and runs there, with a domain, HTTPS and a database.",
    description:
      "Soroi Deploy builds your apps from Git and runs them on servers you buy there, with databases, domains, backups and security fixes.",
    mainAlt: "Soroi Deploy with two servers, the apps on each one and the latest deploys",
    features: [
      ["Apps", "Every push builds and goes live after a health check. The old version serves until then."],
      ["Servers", "Buy one here, or queue a size that is sold out. Many small apps share one server."],
      ["Databases", "Each app can have its own Postgres. Go back to any minute of the last 14 days."],
      ["Domains", "Point a domain at the server and HTTPS comes by itself."],
      ["AI", "Claude plans a change over MCP. You approve what costs money or deletes."],
      ["Security", "Critical vulnerabilities in what you run. Most fixes go on by themselves."],
    ],
    detail: {
      title: "Logs, metrics and the way back",
      text: "Read what the app prints as it runs, see what it uses, and roll back to the version before.",
      alt: "The live logs of an app in Soroi Deploy",
    },
  },
  map: {
    title: "The quick way from here",
    lead: "Routes by car, bike or on foot. In Estonia they go around jams and closed roads.",
    description:
      "Soroi Map finds places and addresses and plans routes by car, bike or on foot. In Estonia the routes go around jams and closed roads. No account needed.",
    mainAlt: "A car route across Tallinn in Soroi Map with three choices and their times",
    features: [
      ["Search", "Places, shops and street addresses. Right-click the map to see what is there."],
      ["Routes", "By car, bike or on foot, with turn-by-turn steps and up to three choices."],
      ["Jams", "Tallinn's buses show which streets are slow. The delay is part of the time."],
      ["Closed roads", "Closures and speed limits on national roads from the Estonian Transport Administration."],
      ["Trip times", "Leave at or arrive by a set time."],
      ["Parking", "Public lots near the destination, with the walk from the lot counted in."],
    ],
    detail: {
      title: "The delay is in the time",
      text: "Each route shows how long it takes and how much of that is traffic. The map itself stays calm.",
      alt: "Three route choices in Soroi Map with their times and traffic delays",
    },
  },
  chat: {
    title: "One chat for work and home",
    lead: "Channels and threads for your team. Private chats for family and friends. One app, one login.",
    description:
      "Soroi Chat is one chat for work and home: channels and threads for your team, private chats and groups for your family and friends, with one login.",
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
    desktop:
      "The same channels and direct messages in a window of their own, with a notification for every mention and direct message.",
  },
  support: {
    title: "Answer customers from one inbox",
    lead: "They ask in a chat on your site or by e-mail. Your team sees every question in one place and answers there.",
    description:
      "Soroi Support puts the questions from the chat on your site and from e-mail in one inbox, where your team answers them.",
    mainAlt: "The Soroi Support inbox with open conversations and one customer question",
    features: [
      ["One team inbox", "Questions from the chat and from e-mail in one list, and who takes each one."],
      ["Chat widget", "One script tag on your site or app. Visitors write without an account."],
      ["E-mail in", "Every inbox has its own address. Forward your support address to it."],
      ["Live", "New questions and answers show at once, in the inbox and in the widget."],
      ["Replies by e-mail", "A visitor who leaves an address gets your answer by e-mail when the chat is closed."],
      ["Your agent", "Your own agent reads the questions and answers them over MCP. The app has no AI of its own."],
    ],
    detail: {
      title: "The whole conversation, wherever it started",
      text: "Chat messages and e-mails land in the same thread. Answer once; Support picks the widget or e-mail.",
      alt: "A conversation in Soroi Support with the customer's messages, a team answer and the assignee",
    },
  },
  apis: {
    title: "API docs that keep up with your code",
    lead: "Your own agent reads the code and writes the docs. Your team opens them in the browser, and your customers get a public page.",
    description:
      "Soroi APIs keeps the docs of your APIs current: endpoints, example answers, curl and guides, for your team and on a public page with only what you pick.",
    mainAlt: "An endpoint in Soroi APIs with its parameters, body fields, a curl command and an example answer",
    features: [
      ["From your code", "Your own agent reads the routes and saves what changed over MCP. The app has no AI of its own."],
      ["Every endpoint", "Parameters, body fields, example answers and a curl command to copy."],
      ["Guides", "Flows show which calls to make, in what order, and what to keep from each answer."],
      ["Public page", "Off until you publish. You pick the endpoints, guides and servers it shows."],
      ["Private parts", "Source links, test cases and internal steps are for the team. They never reach the public page."],
      ["OpenAPI", "Start from an OpenAPI 3 file in JSON."],
    ],
    detail: {
      title: "You see what goes out",
      text: "Tick the endpoints for the public page and look at a preview before anybody else can.",
      alt: "The public page settings in Soroi APIs with the endpoints that go out and the ones that stay private",
    },
  },
  mail: {
    title: "Your Gmail, in a calmer place",
    lead: "Keep your Gmail address. New mail comes in by forwarding, old mail from a Google Takeout file, and what you send still leaves from Gmail.",
    description:
      "Soroi Mail is another home for your Gmail: a list and a conversation you go through with the keyboard, labels, search and replies from the same address, encrypted at rest.",
    mainAlt: "The Soroi Mail inbox with the mail of two addresses in one list and the labels beside it",
    features: [
      ["All by keyboard", "Read, sort, answer and send with keys. Archive one mail and the next one opens."],
      ["All your addresses", "See the mail of all your Gmail addresses in one list, or one address at a time. A number key opens each."],
      ["Old mail too", "Upload the .mbox file from Google Takeout. Messages you already have are left out."],
      ["Safe HTML", "Mails are cleaned and shown in a closed frame. Images from the web stay blocked until you ask."],
      ["Private", "Only you see your mail. The text is encrypted at rest."],
      ["Your agent", "Your own agent can sort, search and draft over MCP. Only you press Send."],
    ],
    detail: {
      title: "The whole thread on one page",
      text: "Messages, your answers and the attachments stay together, and a reply keeps the thread in Gmail too.",
      alt: "A thread in Soroi Mail with an attachment and a reply",
    },
  },
  send: {
    title: "Send e-mail from your code",
    lead: "Receipts, password links and invites leave your app with one call, from your own domain. Use the Soroi SDK, or plain HTTP from any language.",
    description:
      "Soroi Send sends e-mail from your code and your own domain, with the Soroi SDK or plain HTTP. It logs every e-mail and tells your app what happened to it.",
    mainAlt: "The Soroi Send log with recipients, subjects and the status of each e-mail",
    features: [
      ["One call", "Use the Soroi SDK, or send one HTTP request from any language."],
      ["Your domain", "Set the DNS records it shows you. Send checks them and tells you which one is missing."],
      ["Every e-mail", "Sent, delivered, bounced or marked as spam, with the answer of the receiving server."],
      ["Suppression", "An address that bounced or reported spam gets no more e-mail."],
      ["Webhooks", "Your app hears what happened to its e-mails. Every message is signed."],
      ["Your agent", "Your own agent reads the log and checks domains over MCP. The app has no AI of its own."],
    ],
    detail: {
      title: "Find out why it did not arrive",
      text: "Open it to read each step, from your app to the receiving server and its answer.",
      alt: "A bounced e-mail in Soroi Send with its steps and the answer of the receiving server",
    },
  },
};
