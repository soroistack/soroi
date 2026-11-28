import type { Guide } from "~/features/docs/guide-types";

const install = {
  title: "Install",
  code: { language: "sh", code: "pip install hibi" },
};

const env = {
  title: "Add the DSN",
  text: "hibi.init() reads HIBI_DSN from the environment.",
  code: { file: ".env", language: "sh", code: "HIBI_DSN={DSN}" },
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
        title: "Start Hibi and add the middleware",
        text: "Put the middleware last. 404, 403 and 400 errors stay out. The logged-in user comes with each error.",
        code: {
          file: "settings.py",
          language: "python",
          code: `import hibi

hibi.init()

MIDDLEWARE = [
    # ...Django's middleware
    "hibi.django.HibiMiddleware",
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
        title: "Start Hibi",
        code: {
          file: "app.py",
          language: "python",
          code: `import hibi
import hibi.flask
from flask import Flask

hibi.init()

app = Flask(__name__)
hibi.flask.init_app(app)`,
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
        title: "Start Hibi and add the middleware",
        code: {
          file: "main.py",
          language: "python",
          code: `import hibi
from fastapi import FastAPI
from hibi.fastapi import HibiMiddleware

hibi.init()

app = FastAPI()
app.add_middleware(HibiMiddleware)`,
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
        title: "Start Hibi",
        text: "Uncaught errors, also in threads, are sent before the program exits.",
        code: {
          file: "main.py",
          language: "python",
          code: `import hibi

hibi.init(dsn="{DSN}")`,
        },
      },
      {
        title: "Send errors that you catch",
        code: {
          language: "python",
          code: `try:
    charge_card(order)
except Exception:
    hibi.capture_exception(tags={"order": str(order.id)})`,
        },
      },
    ],
  },
];
