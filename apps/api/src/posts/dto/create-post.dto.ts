import { Type } from "class-transformer"
import { Allow, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from "class-validator"
import { CreatePollDto } from "../../polls/dto/create-poll.dto.js"

export class CreatePostDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  title!: string

  @IsString()
  @MinLength(3)
  @MaxLength(255)
  description!: string

  @IsString()
  @MinLength(1)
  content!: string

  @IsOptional()
  @Allow()
  @IsString()
  @MaxLength(20000)
  imageUrls?: string | null

  @IsOptional()
  @Allow()
  @IsString()
  @MaxLength(20000)
  videoUrls?: string | null

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePollDto)
  poll?: CreatePollDto
}

