import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;

    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        reviews: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!product) {
      return NextResponse.json({ message: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({
      deliverables: product.deliverables || [],
      personas: product.personas || [],
      faqs: product.faqs || [],
      spreadImages: product.spreadImages || [],
      reviews: product.reviews || [],
    });

  } catch (error) {
    console.error('Error fetching client product data:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}
