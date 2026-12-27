from pydantic import BaseModel, Field, ConfigDict, StringConstraints
from typing import Annotated, List, Literal, Optional
from datetime import datetime
import uuid


# Une valeur négative ou une date illisible fausserait les totaux : elle est refusée à la saisie.
Day = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
Amount = Annotated[float, Field(allow_inf_nan=False)]
Quantity = Annotated[float, Field(ge=0, allow_inf_nan=False)]
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]
Count = Annotated[int, Field(ge=0)]


def new_id() -> str:
    return str(uuid.uuid4())


# ---------- Auth ----------
class UserCreate(BaseModel):
    email: str
    password: str
    name: str
    role: str = "operator"  # admin | supervisor | operator | geologist


class UserLogin(BaseModel):
    email: str
    password: str


# ---------- Peg ----------
class PegCreate(BaseModel):
    peg_id: str
    zone: str
    coordinates: Optional[dict] = None
    status: str = "active"  # active | completed | pending
    date_installed: Optional[str] = None
    notes: Optional[str] = None


class PegUpdate(BaseModel):
    zone: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None


# ---------- Work Progress ----------
class WorkProgressCreate(BaseModel):
    peg_id: str
    activity: str
    team: str
    progress_percent: Percent = 0.0
    status: str = "in_progress"  # planned | in_progress | completed | blocked
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    notes: Optional[str] = None


# ---------- Drilling ----------
class DrillingCreate(BaseModel):
    peg_id: str
    hole_id: str
    depth_m: Quantity
    diameter_mm: Quantity
    rock_type: Optional[str] = None
    status: str = "planned"
    date: Optional[str] = None
    operator: Optional[str] = None
    notes: Optional[str] = None


# ---------- Blasting ----------
class BlastingCreate(BaseModel):
    peg_id: str
    blast_id: str
    explosives_kg: Quantity
    holes_count: Count
    date: Optional[str] = None
    status: str = "planned"
    result: Optional[str] = None
    advance_after_blast_m: Optional[Quantity] = None
    reentry_minutes: Optional[Count] = None
    notes: Optional[str] = None


# ---------- Production ----------
class ProductionCreate(BaseModel):
    peg_id: str
    date: Day
    material_type: str
    volume_m3: Quantity
    tonnage: Quantity
    equipment_id: Optional[str] = None
    shift: str = "day"  # day | night
    notes: Optional[str] = None


# ---------- Equipment ----------
class EquipmentCreate(BaseModel):
    equipment_id: str
    name: str
    type: str  # excavator | truck | drill | crusher | loader
    status: str = "operational"  # operational | maintenance | breakdown | standby
    hours_used: Quantity = 0.0
    next_service_date: Optional[str] = None
    location: Optional[str] = None
    notes: Optional[str] = None


# ---------- Labor / Teams ----------
class LaborCreate(BaseModel):
    employee_id: str
    name: str
    role: str
    team: str
    shift: str = "day"
    hours_worked: Quantity = 0.0
    date: Optional[str] = None
    peg_id: Optional[str] = None
    origin_status: str = "national"  # national | expat
    contract_type: str = "direct"  # direct | contractor
    notes: Optional[str] = None


# ---------- HSE / Safety ----------
class HSECreate(BaseModel):
    incident_id: str
    type: str  # near_miss | accident | violation | observation
    severity: str = "low"  # low | medium | high | critical
    description: str
    location: str
    date: Day
    reported_by: Optional[str] = None
    status: str = "open"  # open | investigating | closed
    corrective_action: Optional[str] = None


# ---------- Geology ----------
class GeologyCreate(BaseModel):
    sample_id: str
    peg_id: Optional[str] = None
    depth_from: Quantity
    depth_to: Quantity
    rock_type: str
    grade_au_gt: Optional[Quantity] = None  # gold grade g/t
    grade_cu_pct: Optional[Percent] = None  # copper %
    grade_co_pct: Optional[Percent] = None  # cobalt %
    grade_coltan_gt: Optional[Quantity] = None # coltan g/t
    date: Optional[str] = None
    geologist: Optional[str] = None
    notes: Optional[str] = None


# ---------- Support ----------
class SupportCreate(BaseModel):
    ticket_id: str
    category: str  # mechanical | electrical | logistics | IT | other
    priority: str = "medium"
    description: str
    requested_by: str
    assigned_to: Optional[str] = None
    status: str = "open"
    date_created: Optional[str] = None
    date_resolved: Optional[str] = None


# ---------- Financial ----------
class FinancialCreate(BaseModel):
    record_id: str
    date: Day
    category: str  # fuel | maintenance | labor | explosives | equipment | redevance | other
    currency: str = "USD" # USD | CDF
    description: str
    amount: Amount
    amount_usd: Optional[Amount] = None # Converted value
    peg_id: Optional[str] = None
    approved_by: Optional[str] = None
    notes: Optional[str] = None

# ---------- New 3-Apps Models ----------
class PegAdvanceCreate(BaseModel):
    peg_id: str
    shift: str
    date: Day
    drilled_meters: Quantity = 0.0
    blasted_holes: Count = 0
    mucked_tonnage: Quantity = 0.0
    notes: Optional[str] = None

class IncidentCreate(BaseModel):
    title: str
    description: str
    severity: str = "low" # low | medium | high | critical
    location: str
    date: Day
    reported_by: Optional[str] = None
    status: Literal["open", "closed"] = "open"

class HSEChecklistCreate(BaseModel):
    peg_id: str
    shift: str
    date: Day
    face_safe: bool = False
    ventilation_ok: bool = False
    gas_checked: bool = False
    water_sprayed: bool = False
    supports_ok: bool = False
    notes: Optional[str] = None
    shift_boss: Optional[str] = None
    pic: Optional[str] = None
    gas_ch4: Optional[Percent] = None
    gas_co: Optional[Quantity] = None
    gas_o2: Optional[Percent] = None
    reentry_minutes: Optional[Count] = None

BreakdownPhoto = Annotated[str, StringConstraints(
    max_length=400_000, pattern=r"^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$"
)]


class EquipmentPanneCreate(BaseModel):
    equipment_id: str
    issue_type: str
    description: str
    reported_date: Day
    reported_by: Optional[str] = None
    status: str = "open"
    photo: Optional[str] = None
    photos: list[BreakdownPhoto] = Field(default_factory=list, max_length=3)


class ProfilePhotoUpdate(BaseModel):
    photo: BreakdownPhoto | None

class MiniReportCreate(BaseModel):
    shift: str
    date: Day
    peg_id: str
    weather_conditions: str = "normal"
    safety_summary: str
    production_summary: str
    issues_encountered: str
    submitted_by: Optional[str] = None


class PtoCreate(BaseModel):
    employee_id: str
    employee_name: str
    date: Day
    leave_type: str = "conge"
    days: Quantity = 1
    status: str = "pending"
    notes: Optional[str] = None


class FaceExaminationCreate(BaseModel):
    peg_id: str
    date: Day
    examiner: Optional[str] = None
    ground_condition: str = "safe"
    hazards_observed: Optional[str] = None
    ventilation_ok: int = 1
    gas_readings: Optional[str] = None
    action_required: Optional[str] = None
    status: str = "cleared"
    photo: Optional[BreakdownPhoto] = None  # compressee cote client (utils/photo.js)


class GroundSupportCreate(BaseModel):
    peg_id: str
    support_type: str
    quantity: Quantity
    date_installed: Day
    state: str = "good"
    shotcrete_m3: Optional[Quantity] = None
    concrete_m3: Optional[Quantity] = None
    notes: Optional[str] = None

