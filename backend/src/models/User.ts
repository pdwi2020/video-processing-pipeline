import { PrismaClient, User as PrismaUser } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export interface CreateUserInput {
  email: string;
  username: string;
  password: string;
}

export interface UserWithoutPassword extends Omit<PrismaUser, 'password'> {}

export class UserModel {
  /**
   * Create a new user with hashed password
   */
  static async create(data: CreateUserInput): Promise<UserWithoutPassword> {
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        email: data.email,
        username: data.username,
        password: hashedPassword,
      },
    });

    return this.excludePassword(user);
  }

  /**
   * Find user by email
   */
  static async findByEmail(email: string): Promise<PrismaUser | null> {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  /**
   * Find user by username
   */
  static async findByUsername(username: string): Promise<PrismaUser | null> {
    return prisma.user.findUnique({
      where: { username },
    });
  }

  /**
   * Find user by ID (without password)
   */
  static async findById(id: string): Promise<UserWithoutPassword | null> {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    return user ? this.excludePassword(user) : null;
  }

  /**
   * Find user by ID (with password for authentication)
   */
  static async findByIdWithPassword(id: string): Promise<PrismaUser | null> {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  /**
   * Verify user password
   */
  static async verifyPassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  /**
   * Update user
   */
  static async update(id: string, data: Partial<CreateUserInput>): Promise<UserWithoutPassword> {
    const updateData: any = { ...data };

    // Hash password if provided
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, 10);
    }

    const user = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    return this.excludePassword(user);
  }

  /**
   * Delete user
   */
  static async delete(id: string): Promise<void> {
    await prisma.user.delete({
      where: { id },
    });
  }

  /**
   * Check if email exists
   */
  static async emailExists(email: string): Promise<boolean> {
    const count = await prisma.user.count({
      where: { email },
    });
    return count > 0;
  }

  /**
   * Check if username exists
   */
  static async usernameExists(username: string): Promise<boolean> {
    const count = await prisma.user.count({
      where: { username },
    });
    return count > 0;
  }

  /**
   * Get user with video statistics
   */
  static async findByIdWithStats(id: string) {
    const [user, videoStats] = await Promise.all([
      this.findById(id),
      prisma.video.aggregate({
        where: { userId: id },
        _count: true,
        _sum: {
          size: true,
        },
      }),
    ]);

    if (!user) return null;

    return {
      ...user,
      stats: {
        totalVideos: videoStats._count,
        totalSize: videoStats._sum.size || 0,
      },
    };
  }

  /**
   * Authenticate user
   */
  static async authenticate(
    email: string,
    password: string
  ): Promise<UserWithoutPassword | null> {
    const user = await this.findByEmail(email);

    if (!user) {
      return null;
    }

    const isValid = await this.verifyPassword(password, user.password);

    if (!isValid) {
      return null;
    }

    return this.excludePassword(user);
  }

  /**
   * Helper to exclude password from user object
   */
  private static excludePassword(user: PrismaUser): UserWithoutPassword {
    const { password, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  /**
   * List users (admin function)
   */
  static async list(limit: number = 50, offset: number = 0) {
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip: offset,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);

    return {
      users: users.map(user => this.excludePassword(user)),
      total,
      limit,
      offset,
    };
  }
}

export default UserModel;
