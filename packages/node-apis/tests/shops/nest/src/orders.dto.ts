import { Type } from "class-transformer";
import { ArrayMinSize, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";

export class LineDto {
  /** The code of the product. */
  @IsString()
  @MaxLength(20)
  product: string;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

export class NewOrderDto {
  @ValidateNested({ each: true })
  @ArrayMinSize(1)
  @Type(() => LineDto)
  lines: LineDto[];

  @IsOptional()
  @IsIn(["home", "locker"])
  delivery?: string;
}
