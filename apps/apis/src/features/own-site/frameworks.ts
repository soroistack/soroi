export interface Framework {
  name: string;
  install: string;
  file?: string;
  code?: string;
  address: string;
  opens: string;
}

const npm = "npm install @soroi/apis";
const pip = "pip install soroi-apis";
const composer = "composer require soroi/laravel-apis";

export const frameworks: Framework[] = [
  {
    name: "Laravel",
    install: composer,
    address: "/docs",
    opens: "There is no code to add. Open /docs on your computer.",
  },
  {
    name: "Nova",
    install: `${composer}
php artisan vendor:publish --tag=soroi-apis`,
    file: "config/soroi-apis.php",
    code: "'access' => 'nova',",
    address: "/nova/docs",
    opens: "Only people who can open Nova see the docs.",
  },
  {
    name: "Express",
    install: npm,
    file: "Where your app starts",
    code: `import { apis } from "@soroi/apis/express";

app.use("/docs", apis({ name: "Your API" }));`,
    address: "/docs",
    opens: "Start the app with NODE_ENV=development and open /docs.",
  },
  {
    name: "Fastify",
    install: npm,
    file: "Where your app starts",
    code: `import { apis } from "@soroi/apis/fastify";

app.register(apis, { prefix: "/docs", name: "Your API" });`,
    address: "/docs",
    opens: "Start the app with NODE_ENV=development and open /docs.",
  },
  {
    name: "Hono",
    install: npm,
    file: "Where your app starts",
    code: `import { apis } from "@soroi/apis/hono";

app.route("/docs", apis({ name: "Your API" }));`,
    address: "/docs",
    opens: "Start the app with NODE_ENV=development and open /docs.",
  },
  {
    name: "NestJS",
    install: npm,
    file: "src/main.ts",
    code: `import { apis } from "@soroi/apis/nest";

apis(app, { path: "docs", name: "Your API" });`,
    address: "/docs",
    opens: "Start the app with NODE_ENV=development and open /docs.",
  },
  {
    name: "Next.js",
    install: npm,
    file: "app/docs/[[...file]]/route.ts",
    code: `import { apis } from "@soroi/apis/next";

export const GET = apis({ name: "Your API" });`,
    address: "/docs",
    opens: "Run next dev and open /docs. It reads the App Router.",
  },
  {
    name: "FastAPI",
    install: pip,
    file: "main.py",
    code: `from soroi_apis.fastapi import add_docs

add_docs(app, name="Your API")`,
    address: "/docs",
    opens:
      "Run fastapi dev and open /docs. It takes the place of FastAPI's own page.",
  },
  {
    name: "Django",
    install: pip,
    file: "urls.py",
    code: `path("docs/", include("soroi_apis.django.urls")),`,
    address: "/docs/",
    opens: "Open /docs/ while DEBUG is on. It reads REST framework too.",
  },
  {
    name: "Flask",
    install: pip,
    file: "app.py",
    code: `from soroi_apis.flask import add_docs

add_docs(app, name="Your API")`,
    address: "/docs",
    opens: "Run flask run --debug and open /docs.",
  },
];
