import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "pip install soroi-monitor" },
};

const env = {
  title: "Add the DSN",
  text: "soroi_monitor.init() reads SOROI_MONITOR_DSN from the environment.",
  code: { file: ".env", language: "sh", code: "SOROI_MONITOR_DSN={DSN}" },
};

export const pythonGuides: Guide[] = [
  {
    id: "django",
    name: "Django",
    group: "Python",
    sdk: "python",
    summary: "Django 4.2 and later.",
    steps: [
      install,
      env,
      {
        title: "Start Soroi Monitor and add the middleware",
        text: "Put the middleware last. 404, 403 and 400 errors stay out. The logged-in user comes with each error.",
        code: {
          file: "settings.py",
          language: "python",
          code: `import soroi_monitor

soroi_monitor.init()

MIDDLEWARE = [
    # ...Django's middleware
    "soroi_monitor.django.MonitorMiddleware",
]`,
        },
      },
    ],
  },
  {
    id: "flask",
    name: "Flask",
    group: "Python",
    sdk: "python",
    summary: "Flask 2 and 3.",
    steps: [
      install,
      env,
      {
        title: "Start Soroi Monitor",
        code: {
          file: "app.py",
          language: "python",
          code: `import soroi_monitor
import soroi_monitor.flask
from flask import Flask

soroi_monitor.init()

app = Flask(__name__)
soroi_monitor.flask.init_app(app)`,
        },
      },
    ],
  },
  {
    id: "fastapi",
    name: "FastAPI",
    group: "Python",
    sdk: "python",
    summary: "FastAPI, Starlette and other ASGI apps.",
    steps: [
      install,
      env,
      {
        title: "Start Soroi Monitor and add the middleware",
        code: {
          file: "main.py",
          language: "python",
          code: `import soroi_monitor
from fastapi import FastAPI
from soroi_monitor.fastapi import MonitorMiddleware

soroi_monitor.init()

app = FastAPI()
app.add_middleware(MonitorMiddleware)`,
        },
      },
    ],
  },
  {
    id: "python",
    name: "Python",
    group: "Python",
    sdk: "python",
    summary: "Scripts, workers and any other Python app. Python 3.9 and later.",
    steps: [
      install,
      {
        title: "Start Soroi Monitor",
        text: "Uncaught errors, also in threads, are sent before the program exits.",
        code: {
          file: "main.py",
          language: "python",
          code: `import soroi_monitor

soroi_monitor.init(dsn="{DSN}")`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "python",
          code: `try:
    charge_card(order)
except Exception:
    soroi_monitor.capture_exception(tags={"order": str(order.id)})`,
        },
      },
    ],
  },
];
