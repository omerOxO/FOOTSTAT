import type { PrismaClient } from "@prisma/client";
import { editorial, predictions, sameTeam } from "./catalog";
import fs from "node:fs";
export async function seedEditorial(db: PrismaClient) {
  const teams = await db.team.findMany({
    where: { aliases: { some: { provider: "openfootball" } } },
  });
  const teamId = (name: string) =>
    teams.find((t) => sameTeam(t.name, name))?.id;
  await db.$transaction(
    async (tx) => {
      for (const p of editorial.players) {
        const data = {
          name: p.name,
          nationality: p.country,
          birthDate: p.born ? new Date(p.born) : null,
          height: p.height ? String(p.height) : null,
          photo: p.photo,
        };
        await tx.player.upsert({
          where: { id: p.id },
          create: { id: p.id, ...data },
          update: data,
        });
        const team = teamId(p.club);
        const season = await tx.season.findFirst({
          where: {
            year: Number(p.season.slice(0, 4)),
            competition: {
              name: "Premier League",
              aliases: { some: { provider: "openfootball" } },
            },
          },
        });
        if (season && team) {
          const key = { teamId: team, playerId: p.id, seasonId: season.id },
            fields = { number: p.shirt, position: p.position };
          await tx.squadMembership.upsert({
            where: { playerId_teamId_seasonId: key },
            create: { ...key, ...fields },
            update: fields,
          });
          await tx.playerSeasonStat.upsert({
            where: { playerId_teamId_seasonId: key },
            create: { ...key, metrics: p.stats },
            update: { metrics: p.stats },
          });
        }
      }
      for (const s of editorial.socials.filter(
        (s) => s.verified && s.source && s.lastChecked,
      )) {
        const id = teamId(s.entity);
        if (!id) continue;
        const key = { teamId: id, platform: s.platform },
          data = {
            url: s.url,
            verified: true,
            source: s.source,
            checkedAt: new Date(s.lastChecked),
          };
        await tx.teamSocial.upsert({
          where: { teamId_platform: key },
          create: { ...key, ...data },
          update: data,
        });
      }
      for (const t of editorial.transfers) {
        const data = {
          playerId: t.playerId,
          fromId: teamId(t.from),
          toId: teamId(t.to),
          date: new Date(t.date),
          kind: t.type,
          status: t.status,
          source: t.source,
        };
        await tx.transfer.upsert({
          where: { id: t.id },
          create: { id: t.id, ...data },
          update: data,
        });
      }
      for (const n of editorial.news) {
        const url = new URL(n.url).origin;
        const source = await tx.newsSource.upsert({
          where: { url },
          create: { name: n.publisher, url },
          update: { name: n.publisher },
        });
        const fields = {
          title: n.headline,
          summary: n.summary,
          category: n.category,
          status: n.status || "Reported",
          publishedAt: new Date(n.date),
          sourceId: source.id,
        };
        const article = await tx.article.upsert({
          where: { url: n.url },
          create: { url: n.url, ...fields },
          update: fields,
        });
        for (const name of n.teams) {
          const id = teamId(name);
          if (id)
            await tx.articleTeam.createMany({
              data: [{ articleId: article.id, teamId: id }],
              skipDuplicates: true,
            });
        }
        await tx.articlePlayer.createMany({
          data: n.players.map((playerId: string) => ({
            articleId: article.id,
            playerId,
          })),
          skipDuplicates: true,
        });
      }
      const evalReport = JSON.parse(
          fs.readFileSync("ml-service/replay-evaluation.json", "utf8"),
        ),
        versionId = evalReport.version;
      const model = {
        trainedAt: new Date(evalReport.createdAt),
        dataCutoff: new Date(evalReport.splits.validation.last),
        evaluation: evalReport,
      };
      await tx.modelVersion.upsert({
        where: { id: versionId },
        create: { id: versionId, ...model },
        update: model,
      });
      const fixtures = await tx.fixture.findMany({
        where: { provider: "openfootball" },
        select: { externalId: true, id: true },
      });
      const outputs = fixtures.flatMap((f) => {
        const p = predictions[f.externalId];
        return p
          ? [
              {
                fixtureId: f.id,
                versionId,
                generatedAt: new Date(p.generatedAt),
                output: p,
              },
            ]
          : [];
      });
      for (let i = 0; i < outputs.length; i += 200)
        await tx.prediction.createMany({
          data: outputs.slice(i, i + 200),
          skipDuplicates: true,
        });
    },
    { timeout: 90000 },
  );
}
