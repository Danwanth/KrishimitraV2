# ML datasets used by KrishiMitra (sources, licences, mapping)

Raw downloads live in `ml/data/` (git-ignored). Scripts: `ml/scripts/download_mendeley.py`, `prepare_disease_data.py`, `prepare_disease_data_extra.py`.
Up to 700 images per class are sampled (seed 42) from the very large coffee and coconut sets; images are resized to at most 512 px.

## ML-01 disease classifier

| Class keys | Source | Licence | Images used | Notes / caveats |
|---|---|---|---|---|
| `coffee__cercospora`, `coffee__leaf_rust`, `coffee__phoma` | Mendeley Data "JMuBEN" (Jepkoech et al., Data in Brief 2021), doi 10.17632/t2r6rszp5c.1 | CC BY 4.0 | 700 each (of 7681 / 8336 / 6571) | Arabica coffee, Kenya; images are pre-cropped lab-style leaf photos |
| `coffee__healthy`, `coffee__miner` | Mendeley Data "JMuBEN2", doi 10.17632/tgv3zb82nd.1 | CC BY 4.0 | 700 each (of 18984 / 16978) | same as above |
| `tea__algal_leaf_spot`, `tea__brown_blight`, `tea__gray_blight`, `tea__healthy`, `tea__red_leaf_spot` | Hugging Face `Project-AgML/tea_leaf_disease_classification` | CC BY-NC 4.0 (non-commercial, fine for the academic project) | 1000 / 867 / 1000 / 1000 / 1000 | 256x256 crops. 1000 per class looks augmentation-padded, so a random split can leak near-duplicates between train and test; this is why the independent tea field test below is reported. The `helopeltis` class is not in `disease_catalog` and was left out |
| tea independent test only (never trained on) | Mendeley Data "tea sickness dataset" (Kimutai and Foerster), doi 10.17632/j32xdt2ff5 | CC BY 4.0 | 113 / 113 / 100 / 74 / 143 | Used only as `KM_FIELD` test. Its classes anthracnose, bird eye spot and white spot (100, 100, 142 images) are below the 150-image rule and are not trained |
| `rubber__healthy`, `rubber__colletotrichum` | Mendeley Data "BDRubberLeaf", doi 10.17632/4kjz78m7x5 (Bangladesh), `Raw_Dataset` | CC BY 4.0 | 506 / 300 | **Assumption:** the dataset's `Anthracnose` folder is mapped to `rubber__colletotrichum` (Colletotrichum causes anthracnose). Leaf_Spot and Dry_Leaf have no catalogue class. No powdery mildew or abnormal-leaf-fall images in the file |
| `coconut__grey_leaf_spot`, `coconut__leaf_rot` | Mendeley Data "Coconut Tree Disease Dataset", doi 10.1016/j.dib.2023.109690, gh56wbsnj5 (Maharashtra, India) | CC BY 4.0 | 700 each (of 2135 / 1673) | No healthy-leaf class: a healthy coconut leaf can only be referred, not recognised as healthy. Bud rot, bud root dropping and stem bleeding are not leaf classes in the catalogue |

Not covered (no open dataset with at least 150 images found without an account): pepper (Piper nigrum), cardamom, nutmeg. Leads: Roboflow Universe "Pepper Nigrum Disease", Phytopathology Research 2025 (Sreethu et al., Kerala pepper anthracnose / foot rot, CC BY 4.0 paper; image data location unconfirmed). Such crops are always referred to the officer.

None of the datasets are Kerala field photos; expect lower accuracy on phone photos (H-07a asks for own photos).

## ML-02 wildlife detector

See the section added when ML-02 data is collected.
