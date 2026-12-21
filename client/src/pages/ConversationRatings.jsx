import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Box, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { SectionHeader } from "../components/SectionHeader";
import { StatCard, StatGrid } from "../components/StatCard";
import { conversationRatingsApi } from "../api/conversationRatings";

// صفحة "تقييم المحادثات": متوسطات التقييم (تجربة المحادثة، خدمة الموظف، سرعة الرد)
// وآخر التقييمات. العميل بيقيّم من حسابه بشات الويب، وتقييم واحد لكل محادثة.

const cellHead = { fontFamily: '"Cairo"', fontWeight: 700 };
const fmt = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("ar", { maximumFractionDigits: 2 }));

function fmtDateTime(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("ar", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "—";
  }
}

export default function ConversationRatings() {
  const { establishmentId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    conversationRatingsApi
      .list(establishmentId)
      .then((d) => alive && setData(d))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [establishmentId]);

  const s = data?.summary;
  return (
    <Stack spacing={3}>
      {error && <Alert severity="error" sx={{ fontFamily: '"Cairo"' }}>{error}</Alert>}
      <StatGrid>
        <StatCard label="عدد التقييمات" value={s ? s.total : "—"} />
        <StatCard label="تجربة المحادثة" value={fmt(s?.chatExperience)} unit="/ 5" />
        <StatCard label="خدمة الموظف" value={fmt(s?.staffService)} unit="/ 5" />
        <StatCard label="سرعة الرد" value={fmt(s?.responseSpeed)} unit="/ 5" />
      </StatGrid>
      <Paper variant="outlined" sx={{ p: 3 }}>
        <SectionHeader title="آخر التقييمات" />
        {!data || data.ratings.length === 0 ? (
          <Typography variant="body2" sx={{ color: "text.secondary", py: 3, textAlign: "center" }}>
            {loading ? "جاري التحميل…" : "ما في تقييمات بعد."}
          </Typography>
        ) : (
          <Box sx={{ overflowX: "auto", maxHeight: 460, overflowY: "auto" }}>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={cellHead}>الوقت</TableCell>
                  <TableCell align="center" sx={cellHead}>التجربة</TableCell>
                  <TableCell align="center" sx={cellHead}>الموظف</TableCell>
                  <TableCell align="center" sx={cellHead}>السرعة</TableCell>
                  <TableCell sx={cellHead}>التعليق</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.ratings.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{fmtDateTime(r.submittedAt)}</TableCell>
                    <TableCell align="center">{r.chatExperienceScore}</TableCell>
                    <TableCell align="center">{r.staffServiceScore}</TableCell>
                    <TableCell align="center">{r.responseSpeedScore}</TableCell>
                    <TableCell>{r.comment || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>
    </Stack>
  );
}
