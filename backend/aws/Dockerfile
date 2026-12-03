FROM public.ecr.aws/lambda/nodejs:24
WORKDIR ${LAMBDA_TASK_ROOT}
COPY package*.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci && npm cache clean --force
COPY src ./src
COPY docs ./docs
COPY data ./data
COPY aws/handler.js ./aws/handler.js
CMD ["aws/handler.api"]
