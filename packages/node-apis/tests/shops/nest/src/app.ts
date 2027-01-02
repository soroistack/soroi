import { Module, ValidationPipe } from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import { KeyGuard } from "./key.guard.ts";
import { HealthController, OrdersController, OrdersService } from "./orders.ts";

@Module({
  controllers: [HealthController, OrdersController],
  providers: [OrdersService, { provide: APP_GUARD, useClass: KeyGuard }],
})
export class AppModule {}

export async function createApp() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  return app;
}
