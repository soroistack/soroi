// Text styles shared by the read-only Markdown view and the editor, so both look the same.
export const prose =
  "text-sm leading-6 text-fg [overflow-wrap:anywhere] [&>:first-child]:mt-0 [&>:last-child]:mb-0 " +
  "[&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 " +
  "[&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:font-semibold " +
  "[&_a]:text-accent-fg [&_a]:underline-offset-2 [&_a:hover]:underline " +
  "[&_a[href^='/files/']]:rounded-chip [&_a[href^='/files/']]:bg-raised [&_a[href^='/files/']]:px-1.5 [&_a[href^='/files/']]:py-0.5 [&_a[href^='/files/']]:font-medium " +
  "[&_code]:rounded-chip [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs " +
  "[&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:bg-raised [&_pre]:p-3 [&_pre]:text-xs [&_pre_code]:bg-transparent [&_pre_code]:p-0 " +
  "[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-line-strong [&_blockquote]:pl-3 [&_blockquote]:text-fg-muted " +
  "[&_hr]:my-4 [&_hr]:border-line [&_img]:rounded-control [&_img]:inline-block [&_img]:align-bottom [&_img.ProseMirror-selectednode]:outline-2 [&_img.ProseMirror-selectednode]:outline-accent [&_table]:my-3 [&_td]:border [&_td]:border-line [&_td]:px-2 [&_th]:border [&_th]:border-line [&_th]:bg-raised [&_th]:px-2" +
  " [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0.5 [&_ul[data-type=taskList]>li]:flex [&_ul[data-type=taskList]>li]:items-start [&_ul[data-type=taskList]>li]:gap-2 [&_ul[data-type=taskList]>li>div]:min-w-0 [&_ul[data-type=taskList]>li>div]:flex-1 [&_li[data-checked=true]>div]:text-fg-muted [&_ul[data-type=taskList]>li_p]:my-0" +
  " [&_input[type=checkbox]]:accent-accent [&_input[type=checkbox]]:mt-1.5 [&_input[type=checkbox]]:size-3.5 [&_input[type=checkbox]]:shrink-0 [&_input[type=checkbox]]:cursor-pointer [&_input[type=checkbox]:disabled]:cursor-default";
