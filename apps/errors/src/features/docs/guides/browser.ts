import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "npm install @hibi/js" },
};

export const browserGuides: Guide[] = [
  {
    id: "javascript",
    name: "JavaScript",
    group: "Browser",
    sdk: "js",
    summary: "Any website. One script tag, or one import with a bundler.",
    steps: [
      {
        title: "Add the script tag",
        text: "Put it in the <head>, before your own scripts. It catches errors and unhandled promise rejections, with clicks, navigation and fetch calls as breadcrumbs.",
        code: {
          language: "html",
          code: `<script src="{BASE_URL}/hibi.js" data-dsn="{DSN}"></script>`,
        },
      },
      {
        title: "Or use a bundler",
        text: "With Vite, webpack or esbuild, install the package and call init once, at the top of your entry file.",
        code: {
          file: "main.js",
          language: "js",
          code: `import * as Hibi from "@hibi/js";

Hibi.init({ dsn: "{DSN}" });`,
        },
      },
      {
        title: "Send a test error",
        code: {
          language: "js",
          code: `setTimeout(() => {
  throw new Error("Hibi test error");
});`,
        },
      },
    ],
  },
  {
    id: "react",
    name: "React",
    group: "Browser",
    sdk: "js",
    summary: "React apps built with Vite or another bundler.",
    steps: [
      install,
      {
        title: "Start Hibi before React",
        text: "Errors that no error boundary catches are sent on their own. onCaughtError also sends the errors that your error boundaries catch.",
        code: {
          file: "src/main.tsx",
          language: "tsx",
          code: `import * as Hibi from "@hibi/js";
import { createRoot } from "react-dom/client";
import { App } from "./App";

Hibi.init({ dsn: import.meta.env.VITE_HIBI_DSN });

createRoot(document.getElementById("root")!, {
  onCaughtError: (error, info) => {
    Hibi.captureException(error);
    console.error(error, info.componentStack);
  },
}).render(<App />);`,
        },
      },
      {
        title: "Add the DSN",
        code: { file: ".env", language: "sh", code: "VITE_HIBI_DSN={DSN}" },
      },
      {
        title: "Send a test error",
        code: {
          language: "tsx",
          code: `<button onClick={() => { throw new Error("Hibi test error"); }}>
  Break the app
</button>`,
        },
      },
    ],
  },
  {
    id: "vue",
    name: "Vue",
    group: "Browser",
    sdk: "js",
    summary: "Vue 3 apps.",
    steps: [
      install,
      {
        title: "Start Hibi and use its error handler",
        text: "Vue catches errors in components itself, so they never reach the window. The errorHandler sends them.",
        code: {
          file: "src/main.ts",
          language: "ts",
          code: `import * as Hibi from "@hibi/js";
import { createApp } from "vue";
import App from "./App.vue";

Hibi.init({ dsn: import.meta.env.VITE_HIBI_DSN });

const app = createApp(App);
app.config.errorHandler = (error) => {
  Hibi.captureException(error);
  console.error(error);
};
app.mount("#app");`,
        },
      },
      {
        title: "Add the DSN",
        code: { file: ".env", language: "sh", code: "VITE_HIBI_DSN={DSN}" },
      },
    ],
  },
  {
    id: "angular",
    name: "Angular",
    group: "Browser",
    sdk: "js",
    summary: "Angular 17 and later.",
    steps: [
      install,
      {
        title: "Start Hibi",
        code: {
          file: "src/main.ts",
          language: "ts",
          code: `import * as Hibi from "@hibi/js";
import { bootstrapApplication } from "@angular/platform-browser";
import { AppComponent } from "./app/app.component";
import { appConfig } from "./app/app.config";

Hibi.init({ dsn: "{DSN}" });

bootstrapApplication(AppComponent, appConfig);`,
        },
      },
      {
        title: "Send Angular's errors",
        text: "Angular catches errors in components and services. Its ErrorHandler passes them on.",
        code: {
          file: "src/app/app.config.ts",
          language: "ts",
          code: `import { ApplicationConfig, ErrorHandler } from "@angular/core";
import * as Hibi from "@hibi/js";

export const appConfig: ApplicationConfig = {
  providers: [
    {
      provide: ErrorHandler,
      useValue: {
        handleError: (error: unknown) => {
          Hibi.captureException(error);
          console.error(error);
        },
      },
    },
  ],
};`,
        },
      },
    ],
  },
];
