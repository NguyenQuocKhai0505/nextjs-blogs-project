import { Type } from "class-transformer"
import { IsOptional, IsString, MaxLength, ValidateNested } from "class-validator"
import { CreatePollDto } from "../../polls/dto/create-poll.dto.js"

export class CreateStoryDto {
  @IsOptional()
  @IsString()
  imageUrl?: string

  @IsOptional()
  @IsString()
  videoUrl?: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  textContent?: string

  @IsOptional()
  @IsString()
  @MaxLength(32)
  backgroundColor?: string

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePollDto)
  poll?: CreatePollDto
}
