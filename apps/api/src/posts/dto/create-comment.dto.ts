import { Type } from "class-transformer"
import { IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from "class-validator"
import { CreatePollDto } from "../../polls/dto/create-poll.dto.js"

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  parentId?: number

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePollDto)
  poll?: CreatePollDto
}
