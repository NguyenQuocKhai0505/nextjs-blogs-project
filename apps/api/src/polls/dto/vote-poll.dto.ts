import { Type } from "class-transformer"
import { IsInt, Min } from "class-validator"

export class VotePollDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  optionId!: number
}
