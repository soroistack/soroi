import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { AcmeLayout } from "./acme/AcmeLayout";
import { ComponentsPage } from "./acme/ComponentsPage";
import { DashboardPage } from "./acme/DashboardPage";
import { OrderDetailPage } from "./acme/OrderDetailPage";
import { OrdersPage } from "./acme/OrdersPage";
import { AdminRoot } from "./adapters/AdminRoot";
import { NotInDemoPage } from "./adapters/NotInDemoPage";
import { BookingDetailPage } from "./rehviekspress/BookingDetailPage";
import { BookingsPage } from "./rehviekspress/BookingsPage";
import { CalendarPage } from "./rehviekspress/CalendarPage";
import { CustomerPage } from "./rehviekspress/CustomerPage";
import { NewBookingPage } from "./rehviekspress/NewBookingPage";
import { NewInvoicePage } from "./rehviekspress/NewInvoicePage";
import { OverviewPage } from "./rehviekspress/OverviewPage";
import { RehviLayout } from "./rehviekspress/RehviLayout";
import { SettingsPage } from "./rehviekspress/SettingsPage";
import { StoragePage } from "./rehviekspress/StoragePage";
import { VisitPage } from "./rehviekspress/VisitPage";

const rootRoute = createRootRoute({ component: AdminRoot });

const acme = createRoute({
  getParentRoute: () => rootRoute,
  id: "acme",
  component: AcmeLayout,
});

const rehvi = createRoute({
  getParentRoute: () => rootRoute,
  path: "rehviekspress",
  component: RehviLayout,
});

const rehviPages = [
  ["/", OverviewPage],
  ["kalender", CalendarPage],
  ["broneeringud", BookingsPage],
  ["broneeringud/uus", NewBookingPage],
  ["broneeringud/$bookingId", BookingDetailPage],
  ["broneeringud/$bookingId/visiit", VisitPage],
  ["kliendid/$customerId", CustomerPage],
  ["rehvihoidla", StoragePage],
  ["arved/uus", NewInvoicePage],
  ["seaded", SettingsPage],
  ["$", NotInDemoPage],
] as const;

const routeTree = rootRoute.addChildren([
  acme.addChildren([
    createRoute({ getParentRoute: () => acme, path: "/", component: DashboardPage }),
    createRoute({ getParentRoute: () => acme, path: "orders", component: OrdersPage }),
    createRoute({ getParentRoute: () => acme, path: "orders/$orderId", component: OrderDetailPage }),
    createRoute({ getParentRoute: () => acme, path: "components", component: ComponentsPage }),
    createRoute({ getParentRoute: () => acme, path: "$", component: NotInDemoPage }),
  ]),
  rehvi.addChildren(
    rehviPages.map(([path, component]) =>
      createRoute({ getParentRoute: () => rehvi, path, component }),
    ),
  ),
]);

export const router = createRouter({ routeTree });
