import { describe, expect, it } from "vitest";
import { componentOf } from "~/features/frames/server/compile";
import { screenDocument } from "~/features/frames/server/frame-document";

describe("screenDocument", () => {
  it("compiles the screen and its components into one page", () => {
    const html = screenDocument({
      title: "Home",
      code: 'import { Button } from "./components";\nexport default () => <Button />;',
      styles:
        '@import url("https://fonts.googleapis.com/css2?family=Fraunces");\n@theme { --font-display: "Fraunces"; }',
      components: [
        { name: "Button", code: "export const Button = () => <b>Hi</b>;" },
      ],
    });
    expect(html).toContain('"Button": function (module, exports, require)');
    expect(html).toContain('"__screen__": function');
    expect(html).toMatch(/<style>@import url\("https:\/\/fonts/);
    expect(html).toContain('<style type="text/tailwindcss">');
    expect(html).not.toContain("<Button");
  });

  it("keeps a closing script tag in the code from ending the page's script", () => {
    const html = screenDocument({
      title: "Home",
      code: 'export default () => <p>{"</script><script>alert(1)</script>"}</p>;',
      styles: "",
      components: [],
    });
    expect(html.match(/<\/script>/g)).toHaveLength(3);
  });

  it("shows compile errors instead of a broken page", () => {
    const html = screenDocument({
      title: "Home",
      code: "export default () => <div",
      styles: "",
      components: [],
    });
    expect(html).toContain("This screen does not compile.");
  });

  it("passes old HTML screens through with the height report", () => {
    const html = screenDocument({
      title: "Old",
      code: "<!doctype html><html><body><h1>Hi</h1></body></html>",
      styles: "",
      components: [],
    });
    expect(html).toContain("<h1>Hi</h1>");
    expect(html).toContain("SoroiRuntime.reportHeight()</script></body>");
  });
});

describe("componentOf", () => {
  it("reads component names from import paths", () => {
    expect(componentOf("./Button")).toBe("Button");
    expect(componentOf("../components/Button")).toBe("Button");
    expect(componentOf("@/components/Button.tsx")).toBe("Button");
    expect(componentOf("./components")).toBe("*");
    expect(componentOf("components")).toBe("*");
    expect(componentOf("lucide-react")).toBeNull();
  });
});
