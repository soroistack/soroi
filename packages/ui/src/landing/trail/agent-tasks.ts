import type { SuiteAppId } from "@soroi/suite";

import type { LandingAppId } from "../landing-content";

export type AgentTask = {
  can: string;
  ask: string;
  calls: { app: SuiteAppId; tool: string; did: string }[];
  answer: string;
};

export const agentTasks: Record<LandingAppId, AgentTask> = {
  ads: {
    can: "it can read every campaign and propose a change, and nothing runs until you approve it.",
    ask: "Which ads bring the most bookings? Give them more money.",
    calls: [
      { app: "ads", tool: "list_campaigns", did: "Spring service, €7.77 a booking" },
      { app: "ads", tool: "propose_budget", did: "€24 a day, waits for you" },
      { app: "chat", tool: "post_message", did: "Told the shop" },
    ],
    answer: "Spring service does best. Approve the new budget in Ads.",
  },
  analytics: {
    can: "it can add a site to Analytics and tell you who sent the visitors.",
    ask: "The sauna site got busy this week. Find out why and do more of it.",
    calls: [
      { app: "analytics", tool: "get_app_stats", did: "Most came from Jaan's post" },
      { app: "posts", tool: "create_post", did: "One more post in the same look" },
      { app: "chat", tool: "post_message", did: "Told the team in #sauna" },
    ],
    answer: "It was Jaan's post. The next one is ready for you to look at.",
  },
  apis: {
    can: "it reads your code and saves what changed in the docs.",
    ask: "A booking can have guests now. Tell everyone who needs to know.",
    calls: [
      { app: "apis", tool: "save_project", did: "The new field is in the docs" },
      { app: "issues", tool: "update_issue", did: "Moved to Done" },
      { app: "chat", tool: "post_message", did: "Told the team in #api" },
    ],
    answer: "The docs, the board and the team all know about guests.",
  },
  calendar: {
    can: "it can read your calendars, add events and move them.",
    ask: "Find a free evening next week and plan the sauna for it.",
    calls: [
      { app: "calendar", tool: "list_events", did: "Friday evening is free" },
      { app: "calendar", tool: "create_event", did: "Sauna, Friday 18:00" },
      { app: "notes", tool: "create_page", did: "What to bring" },
    ],
    answer: "Friday at 18:00. What to bring is on a page in Notes.",
  },
  newsletters: {
    can: "it can design a newsletter and read how it went. Only you can send it.",
    ask: "The Guji beans are back. Make a newsletter about them.",
    calls: [
      { app: "notes", tool: "get_page", did: "Read the tasting notes" },
      { app: "newsletters", tool: "create_newsletter", did: "New beans from Guji" },
      { app: "calendar", tool: "create_event", did: "Tasting, Saturday 11:00" },
    ],
    answer: "The newsletter is ready for you to read and send.",
  },
  chat: {
    can: "it can read and post in your workspace, and its messages say that an agent wrote them.",
    ask: "Read what the kitchen agreed on today and plan it.",
    calls: [
      { app: "chat", tool: "read_messages", did: "24 messages in #kitchen" },
      { app: "issues", tool: "create_issue", did: "Bake a kringel for 40" },
      { app: "calendar", tool: "create_event", did: "Pick-up, Saturday 10:00" },
      { app: "chat", tool: "post_message", did: "Answered in the thread" },
    ],
    answer: "The kringel is on the board and the pick-up is in the calendar.",
  },
  deploy: {
    can: "it can launch servers, deploy apps, read logs and roll back. A new app or server, and anything that deletes, waits for your OK.",
    ask: "Put the sauna site online and watch it for me.",
    calls: [
      { app: "deploy", tool: "create_app", did: "saun on vosu-1, with your OK" },
      { app: "monitor", tool: "create_monitor", did: "Checks that it is up" },
      { app: "issues", tool: "update_issue", did: "Moved to Done" },
    ],
    answer: "It is live at saun.tammevosu.ee. Monitor tells you if it goes down.",
  },
  design: {
    can: "it designs the screens on your machine and pushes them to the board.",
    ask: "Design the booking page and plan the work.",
    calls: [
      { app: "design", tool: "push_board", did: "Desktop and phone screens" },
      { app: "issues", tool: "create_issue", did: "Build the booking page" },
      { app: "chat", tool: "post_message", did: "Asked Liis and Jaan to look" },
    ],
    answer: "Two screens are on the board, and the work is in Issues.",
  },
  docs: {
    can: "it can find, read and write your documents.",
    ask: "Kertu said yes to the new stove. Write the contract.",
    calls: [
      { app: "docs", tool: "get_document", did: "Read the offer" },
      { app: "docs", tool: "create_document", did: "Contract for Kertu Lepik" },
      { app: "calendar", tool: "create_event", did: "Stove work, three days" },
    ],
    answer: "The contract is ready for you to read, and the work is in your calendar.",
  },
  files: {
    can: "it can find, read, upload and share your files.",
    ask: "Send the carpenter everything for the kitchen.",
    calls: [
      { app: "files", tool: "search_files", did: "Floor plan and measurements" },
      { app: "files", tool: "share_file", did: "A link to the Kitchen folder" },
      { app: "calendar", tool: "create_event", did: "Carpenter, Tuesday 9:00" },
    ],
    answer: "Here is the link for the carpenter. The visit is on Tuesday at 9.",
  },
  git: {
    can: "it can read the code, open and comment on merge requests, run pipelines and read why a job failed.",
    ask: "The Sunday hours are wrong in the booking app. Fix it and open a merge request.",
    calls: [
      { app: "git", tool: "read_file", did: "Found it in src/hours.ts" },
      { app: "git", tool: "create_merge_request", did: "Close at 22 on Sundays" },
      { app: "git", tool: "get_pipeline", did: "All tests passed" },
      { app: "chat", tool: "post_message", did: "Asked Jaan to read it" },
    ],
    answer: "The merge request is open and green. Jaan can read it now.",
  },
  issues: {
    can: "it works on the same board as you: it picks up an issue, writes comments and moves the card.",
    ask: "Take the first issue on the board and finish it.",
    calls: [
      { app: "issues", tool: "list_issues", did: "The booking page comes first" },
      { app: "deploy", tool: "deploy_app", did: "The change is live" },
      { app: "issues", tool: "update_issue", did: "Moved to In Review" },
      { app: "chat", tool: "post_message", did: "Asked Liis to look" },
    ],
    answer: "The booking page is live and waits for Liis to look at it.",
  },
  mail: {
    can: "it can search and read your mail, sort it and write drafts. Only you press Send.",
    ask: "What do I have to answer today?",
    calls: [
      { app: "mail", tool: "list_threads", did: "Nine new, one needs you" },
      { app: "mail", tool: "update_threads", did: "Archived six newsletters" },
      { app: "calendar", tool: "create_event", did: "Chimney, Thursday 9:00" },
      { app: "mail", tool: "create_draft", did: "An answer to Marko" },
    ],
    answer: "Only Marko waits for you. The answer is in Drafts: read it and press Send.",
  },
  map: {
    can: "it can find places and plan a route.",
    ask: "We want to be at the garden by 11. When do we leave?",
    calls: [
      { app: "map", tool: "plan_route", did: "26 minutes by car" },
      { app: "calendar", tool: "create_event", did: "Leave home, 10:30" },
      { app: "notes", tool: "create_page", did: "What to take along" },
    ],
    answer: "Leave at 10:30. It is in your calendar.",
  },
  meet: {
    can: "it can make a meeting, follow the call and write down what you agreed.",
    ask: "Set up a call with Liis and Jaan about the floor plan.",
    calls: [
      { app: "meet", tool: "create_meeting", did: "Floor plan, Thursday 18:00" },
      { app: "calendar", tool: "create_event", did: "With the link to the call" },
      { app: "files", tool: "share_file", did: "Floor plan.png" },
    ],
    answer: "Thursday at 18:00. The link is in the calendar.",
  },
  monitor: {
    can: "it can read every error, answer on the status page and write the postmortem.",
    ask: "What broke the order page? Fix it and tell the customers.",
    calls: [
      { app: "monitor", tool: "get_issue", did: "cakeRow, line 7" },
      { app: "deploy", tool: "deploy_app", did: "The fix is live" },
      { app: "monitor", tool: "post_incident_update", did: "The order page works again" },
      { app: "issues", tool: "create_issue", did: "Test the menu without a cake" },
    ],
    answer: "A cake was off the menu, but the page still looked for it. It works again.",
  },
  notes: {
    can: "it can search your pages, read them and write new ones.",
    ask: "Turn the notes of today's meeting into work.",
    calls: [
      { app: "notes", tool: "get_page", did: "Read the meeting notes" },
      { app: "issues", tool: "create_issue", did: "Four new issues" },
      { app: "calendar", tool: "create_event", did: "Next meeting, Monday 10:00" },
      { app: "notes", tool: "update_page", did: "Added the links to the page" },
    ],
    answer: "Four issues and the next meeting, all linked from your page.",
  },
  pdf: {
    can: "it can read, mark up and fill in your PDFs.",
    ask: "Fill in the form for the class trip and plan the day.",
    calls: [
      { app: "pdf", tool: "get_form", did: "Eight fields to fill in" },
      { app: "pdf", tool: "fill_form", did: "Name, phone and food" },
      { app: "calendar", tool: "create_event", did: "Class trip to Naissaar" },
    ],
    answer: "The form is filled in. Read it before you send it.",
  },
  photos: {
    can: "it can look at your photos, write what is on them and put them into albums.",
    ask: "Make an album of our weekend by the sea.",
    calls: [
      { app: "photos", tool: "search_photos", did: "38 photos from two days" },
      { app: "photos", tool: "create_album", did: "Weekend by the sea" },
      { app: "photos", tool: "describe_photos", did: "Wrote what is on each one" },
      { app: "notes", tool: "create_page", did: "What we did, day by day" },
    ],
    answer: "The album is ready. Search for \"boat\" and you find the boat.",
  },
  posts: {
    can: "it makes the designs and the texts, and you pick one.",
    ask: "Cream buns are back on Tuesday. Make a post and plan it.",
    calls: [
      { app: "posts", tool: "create_post", did: "Cream buns are back" },
      { app: "posts", tool: "add_designs", did: "Three designs to pick from" },
      { app: "calendar", tool: "create_event", did: "Post it, Tuesday 8:00" },
    ],
    answer: "Three designs wait for you. The day is in your calendar.",
  },
  secrets: {
    can: "it can find an item and save a new one, but it never gets a value back.",
    ask: "Do we have all the keys for the new shop?",
    calls: [
      { app: "secrets", tool: "find_items", did: "Two of three, names only" },
      { app: "issues", tool: "create_issue", did: "Ask Jaan for the third key" },
      { app: "notes", tool: "create_page", did: "Where each key is used" },
    ],
    answer: "One is missing. I put it on the board for Jaan.",
  },
  send: {
    can: "it can read the log and check your domains, but it never sees what an e-mail says.",
    ask: "Grete did not get her receipt. Find out why and answer her.",
    calls: [
      { app: "send", tool: "list_emails", did: "It bounced, her mailbox is full" },
      { app: "support", tool: "reply", did: "Told Grete what to do" },
      { app: "issues", tool: "create_issue", did: "Show bounces in the shop" },
    ],
    answer: "Her mailbox was full. I wrote to her in Support.",
  },
  sheets: {
    can: "it can read your sheets, fill in cells and add formulas.",
    ask: "Put the sauna receipts into the sheet.",
    calls: [
      { app: "pdf", tool: "read_pdf", did: "Five receipts" },
      { app: "sheets", tool: "write_cells", did: "Five new rows" },
      { app: "chat", tool: "post_message", did: "Told the others what is left" },
    ],
    answer: "All five are in, and the total is up to date.",
  },
  split: {
    can: "it can add bills and payments and tell you who owes what.",
    ask: "Add the bills from Hiiumaa and tell me who pays whom.",
    calls: [
      { app: "pdf", tool: "read_pdf", did: "Five bills" },
      { app: "split", tool: "add_expense", did: "Five bills in the group" },
      { app: "split", tool: "read_group", did: "One payment is left" },
    ],
    answer: "One payment, and everyone is even.",
  },
  support: {
    can: "it can read the questions, answer them and close them.",
    ask: "Answer the easy questions and give me the rest.",
    calls: [
      { app: "support", tool: "list_conversations", did: "Six open questions" },
      { app: "support", tool: "reply", did: "Four answered" },
      { app: "issues", tool: "create_issue", did: "Booking is slow on phones" },
      { app: "chat", tool: "post_message", did: "Two need a person" },
    ],
    answer: "Four are answered. Two need you, and they are on top of the inbox.",
  },
  time: {
    can: "it can start and stop the timer, add hours and make the report.",
    ask: "Write the April invoice for the garden job.",
    calls: [
      { app: "time", tool: "hours_report", did: "All hours in April" },
      { app: "docs", tool: "create_document", did: "Invoice for April" },
      { app: "sheets", tool: "write_cells", did: "Added to this year's income" },
    ],
    answer: "The invoice is in Docs. Read it before you send it.",
  },
  translate: {
    can: "it can find what is missing and write it in every language, with a reason for each change.",
    ask: "Translate what is missing and put it live.",
    calls: [
      { app: "translate", tool: "list_keys", did: "12 texts have no Finnish" },
      { app: "translate", tool: "upsert_translations", did: "All 12 are in" },
      { app: "deploy", tool: "deploy_app", did: "The site has them now" },
    ],
    answer: "No text is missing any more. Read the Finnish ones when you have time.",
  },
};
