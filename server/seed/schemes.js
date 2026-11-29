import Scheme from '../models/Scheme.js';

export const SCHEMES_SEED = [
  {
    id: 'pm-kisan',
    name: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)',
    minAge: 18,
    maxAge: null,
    maxIncome: null,
    occupations: ['farmer', 'kisan', 'agriculture', 'cultivator'],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'land_acres',
      'category',
      'aadhaar_last4',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Land Ownership Record (Khatauni / B1-P2)',
      'Bank Passbook',
      'Aadhaar-linked Mobile Number'
    ],
    portalUrl: 'https://pmkisan.gov.in'
  },
  {
    id: 'pmay-g',
    name: 'PMAY-G (Pradhan Mantri Awaas Yojana - Gramin)',
    minAge: 18,
    maxAge: null,
    maxIncome: 180000,
    occupations: [],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'annual_income',
      'category',
      'house_type',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'MGNREGA Job Card / SECC-2011 Proof',
      'Bank Passbook',
      'Affidavit of No Pucca House'
    ],
    portalUrl: 'https://pmayg.nic.in'
  },
  {
    id: 'pm-jay',
    name: 'Ayushman Bharat PM-JAY',
    minAge: null,
    maxAge: null,
    maxIncome: 250000,
    occupations: [],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'annual_income',
      'category',
      'ration_card_number',
      'family_members'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Ration Card / PM-JAY Family ID',
      'Income or BPL Certificate'
    ],
    portalUrl: 'https://beneficiary.nha.gov.in'
  },
  {
    id: 'sukanya-samriddhi',
    name: 'Sukanya Samriddhi Yojana',
    minAge: 0,
    maxAge: 10,
    maxIncome: null,
    occupations: [],
    gender: 'female',
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'guardian_name',
      'birth_certificate_no',
      'bank_account'
    ],
    requiredDocs: [
      'Girl Child Birth Certificate',
      'Parent/Guardian Aadhaar Card',
      'Parent/Guardian PAN Card',
      'Address Proof'
    ],
    portalUrl: 'https://www.nsiindia.gov.in'
  },
  {
    id: 'mahtari-vandan',
    name: 'Mahtari Vandan Yojana (Chhattisgarh)',
    minAge: 21,
    maxAge: 60,
    maxIncome: 250000,
    occupations: [],
    gender: 'female',
    states: ['Chhattisgarh'],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'annual_income',
      'category',
      'marital_status',
      'husband_name',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Chhattisgarh Domicile / Residence Proof',
      'Marriage Certificate or Ration Card',
      'Aadhaar-linked Bank Passbook'
    ],
    portalUrl: 'https://mahtarivandan.cgstate.gov.in'
  },
  {
    id: 'pm-mudra',
    name: 'PM Mudra Yojana (PMMY)',
    minAge: 18,
    maxAge: 65,
    maxIncome: null,
    occupations: [
      'business',
      'shopkeeper',
      'vendor',
      'artisan',
      'self-employed',
      'entrepreneur',
      'tailor',
      'carpenter',
      'weaver'
    ],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'annual_income',
      'business_type',
      'loan_amount',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'PAN Card',
      'Business Address / Udyam Registration',
      'Bank Passbook / Statement'
    ],
    portalUrl: 'https://www.mudra.org.in'
  },
  {
    id: 'post-matric-scholarship',
    name: 'Post-Matric Scholarship',
    minAge: 15,
    maxAge: 35,
    maxIncome: 250000,
    occupations: ['student', 'vidyarthi', 'college', 'school'],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'annual_income',
      'category',
      'institution_name',
      'course_name',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Family Income Certificate',
      'Caste Certificate',
      'Previous Year Marksheet',
      'Bonafide / Fee Receipt',
      'Bank Passbook'
    ],
    portalUrl: 'https://scholarships.gov.in'
  },
  {
    id: 'pm-ujjwala',
    name: 'PM Ujjwala Yojana 2.0',
    minAge: 18,
    maxAge: null,
    maxIncome: 200000,
    occupations: [],
    gender: 'female',
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'annual_income',
      'category',
      'ration_card_number',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Ration Card / BPL Certificate',
      'Bank Passbook',
      'Passport Size Photograph'
    ],
    portalUrl: 'https://www.pmuy.gov.in'
  },
  {
    id: 'atal-pension',
    name: 'Atal Pension Yojana (APY)',
    minAge: 18,
    maxAge: 40,
    maxIncome: 500000,
    occupations: [],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'annual_income',
      'pension_amount',
      'nominee_name',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Savings Bank Passbook & IFSC',
      'Active Mobile Number'
    ],
    portalUrl: 'https://www.npscra.nsdl.co.in/scheme-details.php'
  },
  {
    id: 'pm-vishwakarma',
    name: 'PM Vishwakarma Yojana',
    minAge: 18,
    maxAge: null,
    maxIncome: null,
    occupations: [
      'artisan',
      'carpenter',
      'blacksmith',
      'goldsmith',
      'potter',
      'cobbler',
      'tailor',
      'barber',
      'washerman',
      'mason',
      'weaver',
      'craftsperson'
    ],
    gender: null,
    states: [],
    requiredFields: [
      'name',
      'age',
      'gender',
      'state',
      'district',
      'occupation',
      'category',
      'trade_name',
      'bank_account',
      'ifsc'
    ],
    requiredDocs: [
      'Aadhaar Card',
      'Active Mobile Number',
      'Bank Passbook',
      'Ration Card'
    ],
    portalUrl: 'https://pmvishwakarma.gov.in'
  }
];

export async function seedSchemes() {
  for (const scheme of SCHEMES_SEED) {
    await Scheme.findOneAndUpdate(
      { id: scheme.id },
      { $set: scheme },
      { upsert: true, new: true }
    );
  }
  return SCHEMES_SEED.length;
}
