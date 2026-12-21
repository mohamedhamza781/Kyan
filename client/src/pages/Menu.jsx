import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Box,
  Stack,
  Typography,
  Paper,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControlLabel,
  Checkbox,
  Tooltip,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import QrCode2RoundedIcon from "@mui/icons-material/QrCode2Rounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import StarBorderRoundedIcon from "@mui/icons-material/StarBorderRounded";
import { tokens } from "../theme/theme";
import { useAuth } from "../auth/AuthContext";
import { fetchWebChatQrCode } from "../api/webChat";
import { uploadImage, resolveImageUrl } from "../api/uploads";

const EMPTY_ITEM_FORM = { name: "", price: "", isNew: false, categoryId: "", description: "", imageUrls: [] };
const MAX_ITEM_IMAGES = 3;

export default function Menu() {
  const { establishmentId } = useParams();
  const {
    establishments,
    ensureEstablishmentDetail,
    addMenuCategory,
    deleteMenuCategory,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    updateEstablishment,
  } = useAuth();

  useEffect(() => {
    if (establishmentId) ensureEstablishmentDetail(establishmentId);
  }, [establishmentId, ensureEstablishmentDetail]);

  const establishment = establishments.find((e) => e.id === establishmentId);
  const categories = establishment?.menu?.categories ?? [];

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);
  const [formError, setFormError] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);

  // لون المنيو العام (اللون الأساسي لصفحة المنيو الخاصة بهاي المنشأة) -
  // منخزنه محلياً وقت التعديل، ومنحفظه فعلياً (PATCH establishment) بس لما
  // يدوس "حفظ"، عشان ما نبعت طلب لكل نقرة على منتقي اللون
  const [colorDraft, setColorDraft] = useState(null);
  const [savingColor, setSavingColor] = useState(false);
  const currentColor = colorDraft ?? establishment?.menuPrimaryColor ?? "#1f4d2b";
  const colorChanged = colorDraft !== null && colorDraft !== (establishment?.menuPrimaryColor ?? "#1f4d2b");

  async function handleSaveColor() {
    if (!colorChanged) return;
    setSavingColor(true);
    try {
      await updateEstablishment(establishmentId, { menuPrimaryColor: colorDraft });
      setColorDraft(null);
    } finally {
      setSavingColor(false);
    }
  }

  // رمز QR الخاص بشات الويب (العميل بيمسحه بالمطعم عشان تُحسب زيارته -
  // شوف تعليق isValidQrVisit بـwhatsapp.service.js بالباك إند لتفاصيل ليش
  // هاد مهم) - منولّده كسول (بس أول ما صاحب المنشأة يفتح الديالوغ)، ومنكاشه
  // بالـstate عشان ما نطلبه من جديد كل مرة يفتح فيها
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState("");
  const [qrData, setQrData] = useState(null);

  function openQrDialog() {
    setQrDialogOpen(true);
    if (qrData || qrLoading) return;
    setQrLoading(true);
    setQrError("");
    fetchWebChatQrCode(establishment.slug)
      .then((data) => setQrData(data))
      .catch((err) => setQrError(err.message || "تعذّر توليد رمز QR"))
      .finally(() => setQrLoading(false));
  }

  function openAddItem(categoryId) {
    setEditingItem(null);
    setItemForm({ ...EMPTY_ITEM_FORM, categoryId });
    setFormError("");
    setItemDialogOpen(true);
  }

  function openEditItem(categoryId, item) {
    setEditingItem({ categoryId, itemId: item.id });
    setItemForm({
      name: item.name,
      price: String(item.price),
      isNew: Boolean(item.isNew),
      categoryId,
      description: item.description || "",
      // توافق عكسي: أصناف قديمة إلها imageUrl بس (بدون imageUrls) - منعتبرها
      // أول عنصر بمصفوفة من صورة وحدة
      imageUrls: item.imageUrls?.length ? item.imageUrls : item.imageUrl ? [item.imageUrl] : [],
    });
    setFormError("");
    setItemDialogOpen(true);
  }

  // بترفع صورة الصنف للباك إند (نفس مسار /uploads/image يلي بتستخدمه صور
  // الإعلانات والعروض بـPromotions.jsx) وبتضيف الرابط النسبي لمصفوفة صور
  // الفورم (لغاية ٣ صور - شوف MAX_ITEM_IMAGES) - بدون هاي الدالة (كانت
  // غايبة بالكامل عن الفورم) الصورة ما كانت تترفع ولا تنبعت أبداً مع
  // الصنف، فما كانت تظهر بالمنيو العام مهما رفعها صاحب المنشأة "بصريًا"
  async function handleImageChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (itemForm.imageUrls.length >= MAX_ITEM_IMAGES) return;
    setFormError("");
    setUploadingImage(true);
    try {
      const { url } = await uploadImage(file);
      setItemForm((f) => ({ ...f, imageUrls: [...f.imageUrls, url] }));
    } catch (err) {
      setFormError(err.message || "تعذّر رفع الصورة");
    } finally {
      setUploadingImage(false);
    }
  }

  function removeItemImage(indexToRemove) {
    setItemForm((f) => ({ ...f, imageUrls: f.imageUrls.filter((_, i) => i !== indexToRemove) }));
  }

  // بتخلي الصورة بالفهرس المحدد هي "الغلاف" (أول عنصر بمصفوفة imageUrls) -
  // الباك إند دايماً بياخد imageUrls[0] ليكون imageUrl (شوف normalizeImages
  // بـproduct.controller.js)، فهو نفسه يلي بيظهر غلاف الكارد بالمنيو العام
  // (DishCard.jsx)، فمجرد ما نعيد ترتيب المصفوفة هون كافي - بدون أي تعديل
  // على الباك إند
  function setCoverImage(index) {
    setItemForm((f) => {
      if (index <= 0 || index >= f.imageUrls.length) return f;
      const next = [...f.imageUrls];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return { ...f, imageUrls: next };
    });
  }

  function handleSaveItem() {
    const price = Number(itemForm.price);
    if (!itemForm.name.trim()) {
      setFormError("اسم الصنف إلزامي");
      return;
    }
    if (Number.isNaN(price) || price < 0) {
      setFormError("السعر لازم يكون رقم صحيح");
      return;
    }
    const payload = {
      name: itemForm.name.trim(),
      price,
      isNew: itemForm.isNew,
      // اختياري تماماً - بيترسل فاضي لو ما كتب صاحب المنشأة شي
      description: itemForm.description.trim(),
      imageUrls: itemForm.imageUrls,
    };
    if (editingItem) {
      updateMenuItem(establishmentId, editingItem.categoryId, editingItem.itemId, payload);
    } else {
      addMenuItem(establishmentId, itemForm.categoryId, payload);
    }
    setItemDialogOpen(false);
  }

  function handleAddCategory() {
    if (!newCategoryName.trim()) return;
    addMenuCategory(establishmentId, newCategoryName.trim());
    setNewCategoryName("");
    setCategoryDialogOpen(false);
  }

  if (!establishment) return null;

  return (
    <Stack spacing={3.5}>
      {/* الهيدر العلوي */}
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
        <Stack spacing={0.5}>
          <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 800, fontSize: "1.25rem", letterSpacing: "-0.02em" }}>
            المنيو
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.85rem" }}>
            هاد المنيو مستقل عن باقي المنشآت — أي تعديل هون بينعكس فورًا على صفحة <strong>{establishment.name}</strong> العامة
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1.5}>
          <Button
            onClick={() => setCategoryDialogOpen(true)}
            variant="contained"
            color="primary"
            startIcon={<AddRoundedIcon />}
            sx={{
              fontFamily: '"Cairo"',
              fontWeight: 600,
              borderRadius: "12px",
              px: 2.5,
              transition: "all 0.2s ease",
            }}
          >
            قسم جديد
          </Button>
        </Stack>
      </Stack>

      {/* تحكم بلون المنيو العام - كل منشأة بلونها الخاص بدل اللون الأخضر
          الثابت يلي كان مشترك لكل المنشآت */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          borderRadius: "16px",
          border: "1px solid #E2E8F0",
          backgroundColor: "#FFFFFF",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" spacing={2}>
          <Stack spacing={0.5}>
            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
              لون المنيو العام
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              اللون الأساسي يلي بيظهر بصفحة المنيو العامة (العناوين، الأزرار...) الخاصة بـ {establishment.name}
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <Box
              component="input"
              type="color"
              value={currentColor}
              onChange={(e) => setColorDraft(e.target.value)}
              sx={{
                width: 44,
                height: 44,
                p: 0,
                border: `1px solid ${tokens.hairline || "rgba(0,0,0,0.15)"}`,
                borderRadius: "10px",
                cursor: "pointer",
                background: "none",
              }}
            />
            <TextField
              size="small"
              value={currentColor}
              onChange={(e) => setColorDraft(e.target.value)}
              sx={{ width: 120 }}
              inputProps={{ style: { fontFamily: "monospace", direction: "ltr" } }}
            />
            <Button
              variant="contained"
              disabled={!colorChanged || savingColor}
              onClick={handleSaveColor}
              sx={{
                backgroundColor: tokens.ink,
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
                "&:hover": { backgroundColor: tokens.inkSoft || tokens.ink },
              }}
            >
              {savingColor ? "جاري الحفظ…" : "حفظ"}
            </Button>
          </Stack>
        </Stack>
      </Paper>

      {/* رمز QR الخاص بشات الويب - العميل لازم يمسحه فعلياً بالمطعم عشان
          الزيارة (الأولى أو المتكررة) تنحسب صح بالنظام؛ فتح شات الويب من
          غيره (تطبيق مثبّت، رابط قديم...) ما بيسجّل زيارة جديدة */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          borderRadius: "16px",
          border: "1px solid #E2E8F0",
          backgroundColor: "#FFFFFF",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} justifyContent="space-between" spacing={2}>
          <Stack spacing={0.5}>
            <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.95rem" }}>
              رمز QR شات الويب
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              اطبع هاد الرمز وحطّه بالمطعم — الزبون لازم يمسحه عشان تُحسب زيارته وتُضاف نقاطها؛ فتح شات الويب من رابط محفوظ أو تطبيق مثبّت من غيره ما بيسجّل زيارة جديدة
            </Typography>
          </Stack>
          <Button
            onClick={openQrDialog}
            variant="outlined"
            startIcon={<QrCode2RoundedIcon fontSize="small" />}
            sx={{
              borderColor: "#E2E8F0",
              backgroundColor: "#FFFFFF",
              color: "text.primary",
              fontFamily: '"Cairo"',
              fontWeight: 600,
              borderRadius: "12px",
              px: 2,
              whiteSpace: "nowrap",
              "&:hover": {
                backgroundColor: "rgba(0,0,0,0.03)",
                borderColor: "primary.main",
                color: "primary.main",
              },
            }}
          >
            عرض رمز QR
          </Button>
        </Stack>
      </Paper>

      {/* ديالوغ عرض/تحميل رمز QR */}
      <Dialog
        open={qrDialogOpen}
        onClose={() => setQrDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: 4 } }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 800 }}>
          رمز QR شات الويب — {establishment.name}
        </DialogTitle>
        <DialogContent>
          <Stack alignItems="center" spacing={2} sx={{ py: 1 }}>
            {qrLoading && (
              <Typography variant="body2" sx={{ color: "text.secondary", py: 6 }}>
                جاري توليد الرمز...
              </Typography>
            )}
            {qrError && (
              <Typography variant="body2" sx={{ color: "error.main", py: 3, textAlign: "center" }}>
                {qrError}
              </Typography>
            )}
            {qrData && !qrLoading && (
              <>
                <Box
                  component="img"
                  src={qrData.qrDataUrl}
                  alt="QR Code"
                  sx={{
                    width: 260,
                    height: 260,
                    borderRadius: 3,
                    border: `1px solid ${tokens.hairline || "rgba(0,0,0,0.1)"}`,
                    p: 1.5,
                    backgroundColor: "#fff",
                  }}
                />
                <Typography variant="caption" sx={{ color: "text.secondary", direction: "ltr", wordBreak: "break-all", textAlign: "center" }}>
                  {qrData.checkinUrl}
                </Typography>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setQrDialogOpen(false)} sx={{ fontFamily: '"Cairo"', fontWeight: 600 }}>
            إغلاق
          </Button>
          {qrData && (
            <Button
              component="a"
              href={qrData.qrDataUrl}
              download={`qr-${establishment.slug}.png`}
              variant="contained"
              color="primary"
              startIcon={<DownloadRoundedIcon fontSize="small" />}
              sx={{
                fontFamily: '"Cairo"',
                fontWeight: 600,
                borderRadius: "10px",
              }}
            >
              تحميل الصورة
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* قائمة الأقسام بتصميم Glassmorphism */}
      <Stack spacing={2.5}>
        {categories.map((cat) => (
          <Accordion
            key={cat.id}
            defaultExpanded
            elevation={0}
            sx={{
              borderRadius: "16px !important",
              border: "1px solid #E2E8F0",
              backgroundColor: "#FFFFFF",
              boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
              transition: "box-shadow 0.2s ease-in-out",
              overflow: "hidden",
              "&:hover": {
                boxShadow: "0 4px 12px rgba(15, 23, 42, 0.06)",
              },
              "&:before": { display: "none" },
            }}
          >
            <Box sx={{ position: "relative" }}>
              <AccordionSummary
                expandIcon={<ExpandMoreRoundedIcon sx={{ color: tokens.muted }} />}
                sx={{
                  px: 3,
                  py: 1,
                  pl: 6,
                  "&:hover": { backgroundColor: "rgba(0,0,0,0.01)" },
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ width: "100%", pr: 1 }}>
                  <Typography sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "1.05rem" }}>
                    {cat.name}
                    <Typography component="span" variant="caption" sx={{ color: "text.secondary", ml: 1.5, fontWeight: 500 }}>
                      ({cat.items.length} صنف)
                    </Typography>
                  </Typography>
                </Stack>
              </AccordionSummary>
              {/* زر الحذف لازم يكون برّا AccordionSummary (مش جواها) - لأنها
                  أصلاً بترندر كعنصر <button> بنفسها، وحط <IconButton> (زر
                  كمان) جواها بيعمل "button جوا button" (HTML غير صالح +
                  تحذير React + سلوك ضغط غير متوقع بالمتصفح) */}
              <Tooltip title="حذف القسم">
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteCategory(cat.id);
                  }}
                  sx={{
                    position: "absolute",
                    insetInlineEnd: 44,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: tokens.muted,
                    transition: "all 0.2s ease",
                    "&:hover": { color: "error.main", backgroundColor: "rgba(211, 47, 47, 0.08)" },
                  }}
                >
                  <DeleteOutlineRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <AccordionDetails sx={{ px: 3, pb: 3, pt: 0 }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: "#F8FAFC", "& th": { borderBottom: "1px solid #E2E8F0", color: "text.secondary", fontWeight: 700, fontSize: "0.8rem" } }}>
                    <TableCell>الصنف</TableCell>
                    <TableCell>السعر</TableCell>
                    <TableCell>الحالة</TableCell>
                    <TableCell align="left">إجراءات</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {cat.items.map((it) => (
                    <TableRow
                      key={it.id}
                      sx={{
                        transition: "background-color 0.15s ease",
                        "&:hover": { backgroundColor: "rgba(0,0,0,0.02)" },
                        "&:last-child td": { borderBottom: "none" },
                      }}
                    >
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 600, fontSize: "0.92rem" }}>
                        <Stack direction="row" spacing={1.2} alignItems="center">
                          {it.imageUrl ? (
                            <Box
                              component="img"
                              src={resolveImageUrl(it.imageUrl)}
                              alt=""
                              sx={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                            />
                          ) : (
                            <Box
                              sx={{
                                width: 34,
                                height: 34,
                                borderRadius: "50%",
                                bgcolor: "rgba(0,0,0,0.05)",
                                flexShrink: 0,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <ImageOutlinedIcon sx={{ fontSize: 16, color: tokens.mutedLight }} />
                            </Box>
                          )}
                          <Box>
                            {it.name}
                            {it.description && (
                              <Typography
                                component="div"
                                sx={{ fontWeight: 400, fontSize: "0.78rem", color: tokens.muted, mt: 0.25 }}
                              >
                                {it.description}
                              </Typography>
                            )}
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ fontFamily: '"Cairo"', fontWeight: 700, fontSize: "0.92rem" }}>
                        {Number(it.price).toFixed(2)} ₪
                      </TableCell>
                      <TableCell>
                        {it.isNew && (
                          <Chip
                            size="small"
                            label="جديد"
                            color="primary"
                            sx={{
                              borderRadius: "8px",
                              fontWeight: 700,
                              fontSize: "0.72rem",
                              height: 24,
                              px: 0.5,
                            }}
                          />
                        )}
                      </TableCell>
                      <TableCell align="left">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <IconButton
                            size="small"
                            onClick={() => openEditItem(cat.id, it)}
                            sx={{ color: "text.secondary", transition: "all 0.2s ease", "&:hover": { color: "primary.main", backgroundColor: "rgba(0,0,0,0.04)" } }}
                          >
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => setConfirmDeleteItem({ categoryId: cat.id, itemId: it.id, name: it.name })}
                            sx={{ color: tokens.muted, transition: "all 0.2s ease", "&:hover": { color: "error.main", backgroundColor: "rgba(211,47,47,0.08)" } }}
                          >
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                  {cat.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center" sx={{ py: 4, color: "text.secondary", fontSize: "0.88rem" }}>
                        ما في أصناف بهاد القسم بعد
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <Button
                onClick={() => openAddItem(cat.id)}
                size="small"
                startIcon={<AddRoundedIcon fontSize="small" />}
                sx={{
                  mt: 2.5,
                  color: "primary.main",
                  fontFamily: '"Cairo"',
                  fontWeight: 600,
                  borderRadius: "10px",
                  px: 2,
                  py: 0.8,
                  backgroundColor: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  transition: "all 0.2s ease",
                  "&:hover": { borderColor: "primary.main", backgroundColor: "rgba(0,0,0,0.03)" },
                }}
              >
                إضافة صنف
              </Button>
            </AccordionDetails>
          </Accordion>
        ))}

        {categories.length === 0 && (
          <Paper
            elevation={0}
            sx={{
              p: 6,
              textAlign: "center",
              borderRadius: "20px",
              border: `2px dashed ${tokens.hairline || "rgba(0,0,0,0.1)"}`,
              backgroundColor: "transparent",
            }}
          >
            <Typography sx={{ color: "text.secondary", fontFamily: '"Cairo"', fontWeight: 500 }}>
              ما في أقسام بالمنيو بعد — ابدأ بإضافة قسم
            </Typography>
          </Paper>
        )}
      </Stack>

      {/* حوار إضافة قسم */}
      <Dialog
        open={categoryDialogOpen}
        onClose={() => setCategoryDialogOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700, pb: 1 }}>قسم جديد</DialogTitle>
        <DialogContent>
          <TextField
            label="اسم القسم"
            size="small"
            fullWidth
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            sx={{ mt: 1, "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            placeholder="مثال: مشروبات ساخنة"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setCategoryDialogOpen(false)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={handleAddCategory}
            variant="contained"
            color="primary"
            sx={{
              borderRadius: "10px",
              px: 2.5,
              fontWeight: 600,
            }}
          >
            إضافة
          </Button>
        </DialogActions>
      </Dialog>

      {/* حوار إضافة/تعديل صنف */}
      <Dialog
        open={itemDialogOpen}
        onClose={() => setItemDialogOpen(false)}
        fullWidth
        maxWidth="xs"
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700, pb: 1 }}>
          {editingItem ? "تعديل صنف" : "صنف جديد"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {formError && (
              <Typography variant="caption" sx={{ color: "error.main", fontWeight: 600 }}>
                {formError}
              </Typography>
            )}

            {/* رفع صور الصنف - لغاية ٣ صور، بتظهر بديالوغ معرض الصور لما
                الزبون يضغط على كارد الصنف بالمنيو العام (شوف DishCard.jsx
                وDishGalleryDialog.jsx). أول صورة بالمصفوفة هي غلاف الكارد
                نفسه يلي بيظهر بشبكة المنيو - صاحب المنشأة فيه يغيّرها بالضغط
                على نجمة أي صورة تانية (شوف setCoverImage فوق) */}
            <Stack spacing={1}>
              <Typography sx={{ fontFamily: '"Cairo"', fontSize: "0.8rem", fontWeight: 600, color: tokens.muted }}>
                صور الصنف ({itemForm.imageUrls.length}/{MAX_ITEM_IMAGES})
                {itemForm.imageUrls.length > 1 && (
                  <Box component="span" sx={{ fontWeight: 400, color: tokens.mutedLight }}>
                    {" "}— دوس ⭐ على أي صورة لتخليها غلاف الكارد
                  </Box>
                )}
              </Typography>
              <Stack direction="row" spacing={1}>
                {itemForm.imageUrls.map((url, i) => {
                  const isCover = i === 0;
                  return (
                    <Box key={url + i} sx={{ position: "relative", width: 88, height: 88, flexShrink: 0 }}>
                      <Box
                        component="img"
                        src={resolveImageUrl(url)}
                        alt={`معاينة ${i + 1}`}
                        sx={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          borderRadius: "10px",
                          border: "2px solid",
                          borderColor: isCover ? "primary.main" : "transparent",
                          display: "block",
                        }}
                      />
                      {isCover ? (
                        <Chip
                          label="الغلاف"
                          size="small"
                          color="primary"
                          sx={{
                            position: "absolute",
                            bottom: 4,
                            insetInlineStart: 4,
                            insetInlineEnd: 4,
                            height: 18,
                            fontSize: "0.6rem",
                            fontWeight: 700,
                            fontFamily: '"Cairo"',
                            "& .MuiChip-label": { px: 0.5 },
                          }}
                        />
                      ) : (
                        <Tooltip title="خلّيها غلاف الكارد">
                          <IconButton
                            size="small"
                            onClick={() => setCoverImage(i)}
                            sx={{
                              position: "absolute",
                              bottom: -6,
                              insetInlineStart: -6,
                              bgcolor: "background.paper",
                              boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                              width: 22,
                              height: 22,
                              "&:hover": { bgcolor: "background.paper" },
                            }}
                          >
                            <StarBorderRoundedIcon sx={{ fontSize: 15, color: tokens.muted }} />
                          </IconButton>
                        </Tooltip>
                      )}
                      <IconButton
                        size="small"
                        onClick={() => removeItemImage(i)}
                        sx={{
                          position: "absolute",
                          top: -6,
                          insetInlineEnd: -6,
                          bgcolor: "background.paper",
                          boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
                          width: 22,
                          height: 22,
                          "&:hover": { bgcolor: "background.paper" },
                        }}
                      >
                        <DeleteOutlineRoundedIcon sx={{ fontSize: 14, color: "error.main" }} />
                      </IconButton>
                    </Box>
                  );
                })}

                {itemForm.imageUrls.length < MAX_ITEM_IMAGES && (
                  <Button
                    component="label"
                    disabled={uploadingImage}
                    sx={{
                      width: 88,
                      height: 88,
                      flexShrink: 0,
                      borderRadius: "10px",
                      border: "1px dashed",
                      borderColor: "rgba(0,0,0,0.2)",
                      color: tokens.muted,
                      display: "flex",
                      flexDirection: "column",
                      gap: 0.5,
                    }}
                  >
                    <CloudUploadRoundedIcon fontSize="small" />
                    <Typography sx={{ fontFamily: '"Cairo"', fontSize: "0.65rem" }}>
                      {uploadingImage ? "جاري الرفع..." : "إضافة"}
                    </Typography>
                    <input type="file" accept="image/*" hidden onChange={handleImageChange} />
                  </Button>
                )}

              </Stack>
            </Stack>

            <TextField
              label="اسم الصنف"
              size="small"
              fullWidth
              value={itemForm.name}
              onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="السعر (₪)"
              size="small"
              type="number"
              fullWidth
              value={itemForm.price}
              onChange={(e) => setItemForm((f) => ({ ...f, price: e.target.value }))}
              inputProps={{ step: "0.01", min: 0 }}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            <TextField
              label="وصف الصنف (اختياري)"
              placeholder="مثلاً: مكوّنات الطبق أو طريقة التقديم"
              size="small"
              fullWidth
              multiline
              minRows={2}
              value={itemForm.description}
              onChange={(e) => setItemForm((f) => ({ ...f, description: e.target.value }))}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
            />
            {!editingItem && (
              <TextField
                select
                label="القسم"
                size="small"
                fullWidth
                value={itemForm.categoryId}
                onChange={(e) => setItemForm((f) => ({ ...f, categoryId: e.target.value }))}
                sx={{ "& .MuiOutlinedInput-root": { borderRadius: "12px" } }}
              >
                {categories.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.name}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <FormControlLabel
              control={
                <Checkbox
                  checked={itemForm.isNew}
                  onChange={(e) => setItemForm((f) => ({ ...f, isNew: e.target.checked }))}
                  color="primary"
                />
              }
              label={
                <Typography sx={{ fontFamily: '"Cairo"', fontSize: "0.85rem", fontWeight: 500 }}>
                  عرضه كصنف جديد (New)
                </Typography>
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setItemDialogOpen(false)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={handleSaveItem}
            variant="contained"
            color="primary"
            disabled={uploadingImage}
            sx={{
              borderRadius: "10px",
              px: 2.5,
              fontWeight: 600,
            }}
          >
            حفظ
          </Button>
        </DialogActions>
      </Dialog>

      {/* تأكيد حذف قسم */}
      <Dialog
        open={Boolean(confirmDeleteCategory)}
        onClose={() => setConfirmDeleteCategory(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>حذف القسم؟</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary", fontFamily: '"Cairo"' }}>
            رح ينحذف معه كل الأصناف يلي جواه. هذا الإجراء نهائي.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteCategory(null)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={() => {
              deleteMenuCategory(establishmentId, confirmDeleteCategory);
              setConfirmDeleteCategory(null);
            }}
            variant="contained"
            color="error"
            sx={{ borderRadius: "10px", px: 2.5, fontWeight: 600 }}
          >
            حذف
          </Button>
        </DialogActions>
      </Dialog>

      {/* تأكيد حذف صنف */}
      <Dialog
        open={Boolean(confirmDeleteItem)}
        onClose={() => setConfirmDeleteItem(null)}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "20px",
            p: 1,
            backdropFilter: "blur(16px)",
            background: (theme) =>
              theme.palette.mode === "dark" ? "rgba(30,30,30,0.9)" : "rgba(255,255,255,0.95)",
            boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
          },
        }}
      >
        <DialogTitle sx={{ fontFamily: '"Cairo"', fontWeight: 700 }}>
          حذف "{confirmDeleteItem?.name}"؟
        </DialogTitle>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteItem(null)} sx={{ color: tokens.muted, borderRadius: "10px" }}>
            إلغاء
          </Button>
          <Button
            onClick={() => {
              deleteMenuItem(establishmentId, confirmDeleteItem.categoryId, confirmDeleteItem.itemId);
              setConfirmDeleteItem(null);
            }}
            variant="contained"
            color="error"
            sx={{ borderRadius: "10px", px: 2.5, fontWeight: 600 }}
          >
            حذف
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}