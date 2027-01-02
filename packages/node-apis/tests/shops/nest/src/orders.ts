import { Body, Controller, Delete, Get, HttpCode, Injectable, NotFoundException, Param, ParseIntPipe, Post, Query } from "@nestjs/common";
import { type Order, type OrderStatus, orders } from "./data.ts";
import { Public } from "./key.guard.ts";
import { NewOrderDto } from "./orders.dto.ts";

@Injectable()
export class OrdersService {
  async find(id: number): Promise<Order> {
    const order = orders.find((one) => one.id === id);
    if (!order) throw new NotFoundException(`There is no order ${id}.`);
    return order;
  }
}

@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  async findAll(@Query("status") status?: OrderStatus, @Query("page", new ParseIntPipe({ optional: true })) page = 1) {
    const data = orders.filter((order) => !status || order.status === status);
    return { data, page, total: data.length };
  }

  /**
   * Place an order.
   *
   * The order waits 15 minutes for its payment.
   */
  @Post()
  create(@Body() _order: NewOrderDto): Order {
    return orders[0]!;
  }

  @Get(":id")
  findOne(@Param("id", ParseIntPipe) id: number) {
    return this.orders.find(id);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id", ParseIntPipe) id: number): Promise<void> {
    await this.orders.find(id);
  }

  /** @hidden */
  @Post("recount")
  recount() {
    return { ok: true };
  }
}

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  check() {
    return { ok: true };
  }
}
