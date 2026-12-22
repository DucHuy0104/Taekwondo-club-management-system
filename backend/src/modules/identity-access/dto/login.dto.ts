import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'admin@taekwondo.local',
    description: 'Email hoặc số điện thoại đăng nhập',
  })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập email hoặc số điện thoại.' })
  identifier: string;

  @ApiProperty({
    example: 'Admin@123456',
    description: 'Mật khẩu đăng nhập',
  })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải có ít nhất 6 ký tự.' })
  password: string;
}
