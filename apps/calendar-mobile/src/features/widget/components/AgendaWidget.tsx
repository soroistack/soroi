import type { Widget } from "expo-widgets";
import type { AgendaWidgetProps } from "~/features/widget/agenda";

// Web and tests have no home screen widget. Metro picks AgendaWidget.ios.tsx or .android.tsx on phones.
// This file must stay .tsx: Metro tries .ts before .tsx, so a .ts fallback would win over .ios.tsx.
const widget: Widget<AgendaWidgetProps> | null = null;

export default widget;
